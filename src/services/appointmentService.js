import "server-only";

import { randomBytes } from "node:crypto";
import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";
import { sendEmail } from "@/services/emailService";
import {
  lockDailySequence,
  validateBookingSlot,
} from "@/services/bookingSlotService";

function getClinicToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

async function getExistingIdempotent(connection, clinicId, key) {
  const [rows] = await connection.execute(
    `SELECT id, token_number, public_token_id
     FROM tokens
     WHERE clinic_id = ?
       AND idempotency_key = ?
     LIMIT 1`,
    [clinicId, key],
  );

  return rows[0] || null;
}

async function allocateTokenNumber(connection, clinicId, date) {
  await connection.execute(
    `INSERT INTO daily_sequences (
       clinic_id, token_date, last_token_number, online_tokens_issued
     )
     VALUES (?, ?, 0, 0)
     ON DUPLICATE KEY UPDATE clinic_id = VALUES(clinic_id)`,
    [clinicId, date],
  );

  const [sequenceRows] = await connection.execute(
    `SELECT last_token_number
     FROM daily_sequences
     WHERE clinic_id = ? AND token_date = ?
     FOR UPDATE`,
    [clinicId, date],
  );

  const [maxRows] = await connection.execute(
    `SELECT COALESCE(MAX(token_number), 0) AS max_number
     FROM tokens
     WHERE clinic_id = ? AND token_date = ?`,
    [clinicId, date],
  );

  const nextNumber =
    Math.max(
      Number(sequenceRows[0].last_token_number),
      Number(maxRows[0].max_number),
    ) + 1;

  if (!Number.isSafeInteger(nextNumber) || nextNumber > 4294967295) {
    throw new Error("Daily token limit reached.");
  }

  await connection.execute(
    `UPDATE daily_sequences
     SET last_token_number = ?
     WHERE clinic_id = ? AND token_date = ?`,
    [nextNumber, clinicId, date],
  );

  return nextNumber;
}
async function getActiveService(connection, clinicId, serviceId) {
  const [rows] = await connection.execute(
    `SELECT id, name, consultation_fee, duration_minutes
     FROM services
     WHERE id = ? AND clinic_id = ? AND is_active = 1
     LIMIT 1`,
    [serviceId, clinicId],
  );

  return rows[0] || null;
}

function timeToMinutes(value) {
  const [hours, minutes] = String(value).slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(value) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

async function sendAppointmentConfirmationEmail(appointment) {
  const email = appointment.patientEmail?.trim();

  if (!email) {
    console.info("Appointment confirmation email skipped: no patient email.", {
      appointmentId: appointment.id,
    });
    return;
  }

  const statusText =
    appointment.status === "pending_confirmation"
      ? "Awaiting clinic confirmation"
      : "Confirmed";

  const subject = `Queuely Appointment Confirmation - Token #${appointment.tokenNumber}`;
  const text = `
Hello ${appointment.patientName},

Your appointment has been successfully booked.

Clinic: ${appointment.clinicName}
Patient: ${appointment.patientName}
Token Number: ${appointment.tokenNumber}
Date: ${appointment.consultationDate}
Time: ${appointment.consultationTime}
Service: ${appointment.serviceName}
Status: ${statusText}
Tracking Code: ${appointment.publicTokenId}

Queuely - Skip the queue, not the doctor.
  `.trim();

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#0F172A;">
      <h2 style="color:#2563EB;">Queuely</h2>
      <h3>Appointment Booking Confirmation</h3>
      <p>Hello ${escapeHtml(appointment.patientName)},</p>
      <p>Your appointment has been successfully booked.</p>
      <div style="padding:18px;background:#F1F5F9;border-radius:10px;">
        <p><strong>Clinic:</strong> ${escapeHtml(appointment.clinicName)}</p>
        <p><strong>Patient:</strong> ${escapeHtml(appointment.patientName)}</p>
        <p><strong>Token Number:</strong> ${escapeHtml(appointment.tokenNumber)}</p>
        <p><strong>Tracking Code:</strong>${escapeHtml(appointment.publicTokenId)}</p>
        <p><strong>Date:</strong> ${escapeHtml(appointment.consultationDate)}</p>
        <p><strong>Time:</strong> ${escapeHtml(appointment.consultationTime)}</p>
        <p><strong>Service:</strong> ${escapeHtml(appointment.serviceName)}</p>
        <p><strong>Status:</strong> ${escapeHtml(statusText)}</p>
      </div>
      <p>Thank you for choosing Queuely.</p>
      <p style="color:#2563EB;font-weight:bold;">Skip the queue, not the doctor.</p>
    </div>
  `;

  try {
    await sendEmail({
      to: email,
      subject,
      text,
      html,
      fromName: "Queuely",
    });

    console.info("Appointment confirmation email sent.", {
      appointmentId: appointment.id,
    });
  } catch (error) {
    // A mail delivery problem must never roll back a committed booking.
    console.error("Appointment confirmation email failed:", {
      appointmentId: appointment.id,
      message: error instanceof Error ? error.message : "Unknown email error",
    });
  }
}


async function findAppointmentTimeConflict(
  connection,
  clinicId,
  date,
  requestedTime,
  durationMinutes,
) {
  const [rows] = await connection.execute(
    `SELECT
       t.consultation_time,
       COALESCE(s.duration_minutes, 10) AS duration_minutes
     FROM tokens t
     LEFT JOIN services s
       ON s.id = t.service_id
       AND s.clinic_id = t.clinic_id
     WHERE t.clinic_id = ?
       AND t.token_date = ?
       AND t.deleted_at IS NULL
       AND t.consultation_time IS NOT NULL
       AND t.status NOT IN ('cancelled', 'no_show')
     FOR UPDATE`,
    [clinicId, date],
  );

  const requestedStart = timeToMinutes(requestedTime);
  const duration = Math.max(1, Number(durationMinutes) || 10);
  const buffer = 5;

  const occupied = rows.map((row) => {
    const start = timeToMinutes(row.consultation_time);
    return {
      start,
      end: start + Math.max(1, Number(row.duration_minutes) || 10),
    };
  });

  const isAvailable = (start) =>
    !occupied.some(
      (slot) =>
        start < slot.end + buffer &&
        start + duration + buffer > slot.start,
    );

  if (isAvailable(requestedStart)) {
    return { conflict: false };
  }

  for (let suggested = requestedStart + 5; suggested < 1440; suggested += 5) {
    if (isAvailable(suggested)) {
      return {
        conflict: true,
        suggestedTime: minutesToTime(suggested),
      };
    }
  }

  return { conflict: true, suggestedTime: null };
}


export async function getAppointments({
  clinicId,
  role,
  date,
  status,
  search,
}) {
  const conditions = ["t.clinic_id = ?", "t.deleted_at IS NULL"];

  const values = [clinicId];

  if (role === "receptionist") {
    conditions.push("t.show_in_reception = 1");
  }

  if (date) {
    conditions.push("t.token_date = ?");
    values.push(date);
  }

  if (status) {
    conditions.push("t.status = ?");
    values.push(status);
  }

  if (search) {
    conditions.push(
      "(t.patient_name LIKE ? OR t.patient_phone LIKE ? OR CAST(t.token_number AS CHAR) = ?)",
    );

    values.push(`%${search}%`, `%${search}%`, search);
  }

  const [rows] = await pool.execute(
    `SELECT
       t.id,
       c.clinic_name AS clinic_name,
       t.token_number,
       t.public_token_id,
       t.patient_name,
       t.patient_phone,
       t.patient_email,
       t.service_id,
       COALESCE(t.service_name_snapshot, s.name) AS service_name,
       t.consultation_fee,
       DATE_FORMAT(t.token_date, '%Y-%m-%d') AS consultation_date,
       TIME_FORMAT(t.consultation_time, '%H:%i') AS consultation_time,
       t.status,
       t.booking_source,
       t.payment_status,
       t.paid_at,
       t.confirmed_at,
       t.show_in_reception,
       t.created_at
     FROM tokens t
     INNER JOIN clinics c
       ON c.id = t.clinic_id
     LEFT JOIN services s
       ON s.id = t.service_id
       AND s.clinic_id = t.clinic_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY t.token_date DESC, t.token_number DESC
     LIMIT 300`,
    values,
  );

  return rows;
}

export async function createAppointment({
  clinicId,
  userId,
  ipAddress,
  data,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [clinicRows] = await connection.execute(
      `SELECT clinic_name
       FROM clinics
       WHERE id = ?
       LIMIT 1`,
      [clinicId],
    );

    if (!clinicRows.length) {
      await connection.rollback();

      return {
        success: false,
        status: 404,
        message: "Clinic not found.",
      };
    }

    const clinicName = clinicRows[0].clinic_name;

    /*
     * Lock first: both online and walk-in bookings use
     * exactly the same clinic/date lock.
     */
    await lockDailySequence(
      connection,
      clinicId,
      data.consultationDate,
    );

    const [existingRows] = await connection.execute(
      `SELECT id, token_number, public_token_id
       FROM tokens
       WHERE clinic_id = ?
         AND idempotency_key = ?
       LIMIT 1`,
      [clinicId, data.idempotencyKey],
    );

    if (existingRows.length) {
      const existing = existingRows[0];

      await connection.commit();

      return {
        success: true,
        duplicate: true,
        appointment: {
          id: existing.id,
          tokenNumber: existing.token_number,
          publicTokenId: existing.public_token_id,
          clinicName,
        },
      };
    }

    const [settingsRows] = await connection.execute(
      `SELECT walkin_token_enabled
       FROM clinic_settings
       WHERE clinic_id = ?
       LIMIT 1`,
      [clinicId],
    );

    if (
      !settingsRows.length ||
      !Boolean(settingsRows[0].walkin_token_enabled)
    ) {
      await connection.rollback();

      return {
        success: false,
        status: 403,
        message: "Walk-in token generation is currently disabled.",
      };
    }

    const [serviceRows] = await connection.execute(
      `SELECT id, name, consultation_fee
       FROM services
       WHERE id = ?
         AND clinic_id = ?
         AND is_active = 1
       LIMIT 1`,
      [data.serviceId, clinicId],
    );

    if (!serviceRows.length) {
      await connection.rollback();

      return {
        success: false,
        status: 400,
        message: "Selected service is unavailable.",
      };
    }

    const service = serviceRows[0];

    const slot = await validateBookingSlot({
      connection,
      clinicId,
      date: data.consultationDate,
      time: data.consultationTime,
    });

    if (!slot.ok) {
      await connection.rollback();

      return {
        success: false,
        status: slot.status,
        code: slot.code,
        message: slot.message,
      };
    }

    const publicTokenId = randomBytes(32).toString("hex");

    const [result] = await connection.execute(
      `INSERT INTO tokens (
         clinic_id,
         service_id,
         token_number,
         public_token_id,
         patient_name,
         patient_phone,
         patient_email,
         booking_source,
         payment_status,
         paid_at,
         status,
         priority_level,
         token_date,
         consultation_time,
         slot_duration_minutes,
         idempotency_key,
         created_by,
         service_name_snapshot,
         consultation_fee,
         show_in_reception
       )
       VALUES (
         ?, ?, ?, ?, ?, ?, ?,
         'walkin', 'paid', NOW(), 'waiting', 0,
         ?, ?, ?, ?, ?, ?, ?, 1
       )`,
      [
        clinicId,
        service.id,
        slot.tokenNumber,
        publicTokenId,
        data.patientName,
        data.patientPhone,
        data.patientEmail,
        data.consultationDate,
        data.consultationTime,
        slot.durationMinutes,
        data.idempotencyKey,
        userId,
        service.name,
        service.consultation_fee,
      ],
    );

    await connection.execute(
      `UPDATE daily_sequences
       SET last_token_number = GREATEST(last_token_number, ?)
       WHERE clinic_id = ?
         AND token_date = ?`,
      [
        slot.tokenNumber,
        clinicId,
        data.consultationDate,
      ],
    );

    await connection.execute(
      `INSERT INTO queue_events (
         clinic_id,
         token_id,
         user_id,
         event_type,
         old_status,
         new_status,
         event_details
       )
       VALUES (?, ?, ?, 'token_created', NULL, 'waiting', ?)`,
      [
        clinicId,
        result.insertId,
        userId,
        JSON.stringify({
          source: "walkin",
          tokenNumber: slot.tokenNumber,
          serviceId: service.id,
          consultationTime: data.consultationTime,
        }),
      ],
    );

    await createAuditLog({
      actorUserId: userId,
      clinicId,
      action: "appointment_created",
      entityType: "token",
      entityId: result.insertId,
      details: {
        tokenNumber: slot.tokenNumber,
        serviceId: service.id,
        consultationDate: data.consultationDate,
        consultationTime: data.consultationTime,
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    const appointment = {
      id: result.insertId,
      tokenNumber: slot.tokenNumber,
      publicTokenId,
      clinicName,
      patientName: data.patientName,
      patientEmail: data.patientEmail,
      consultationDate: data.consultationDate,
      consultationTime: data.consultationTime,
      serviceName: service.name,
      consultationFee: service.consultation_fee,
      status: "waiting",
      paymentStatus: "paid",
    };

    await sendAppointmentConfirmationEmail(appointment);

    return {
      success: true,
      duplicate: false,
      appointment,
    };
  } catch (error) {
    await connection.rollback();

    if (error.code === "ER_DUP_ENTRY") {
      return {
        success: false,
        status: 409,
        message: "This booking has already been submitted or this slot was just booked. Refresh availability and try again.",
      };
    }

    throw error;
  } finally {
    connection.release();
  }
}


export async function createOnlineAppointment({
  clinicSlug,
  ipAddress,
  data,
}) {
  if (
    typeof clinicSlug !== "string" ||
    !clinicSlug.trim() ||
    clinicSlug.length > 150
  ) {
    return {
      success: false,
      status: 404,
      message: "Clinic not found.",
    };
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [clinicRows] = await connection.execute(
      `SELECT
         c.id,
         c.clinic_name,
         s.online_token_enabled,
         s.daily_online_limit
       FROM clinics c
       INNER JOIN clinic_settings s
         ON s.clinic_id = c.id
       WHERE c.slug = ?
         AND c.is_active = 1
         AND c.archived_at IS NULL
       LIMIT 1`,
      [clinicSlug.trim()],
    );

    const clinic = clinicRows[0];

    if (!clinic) {
      await connection.rollback();

      return {
        success: false,
        status: 404,
        message: "Clinic not found.",
      };
    }

    if (!Boolean(clinic.online_token_enabled)) {
      await connection.rollback();

      return {
        success: false,
        status: 403,
        message: "Online appointment booking is currently disabled.",
      };
    }

    const clinicId = clinic.id;

    await lockDailySequence(
      connection,
      clinicId,
      data.consultationDate,
    );

    const [existingRows] = await connection.execute(
      `SELECT id, token_number, public_token_id
       FROM tokens
       WHERE clinic_id = ?
         AND idempotency_key = ?
       LIMIT 1`,
      [clinicId, data.idempotencyKey],
    );

    if (existingRows.length) {
      const existing = existingRows[0];

      await connection.commit();

      return {
        success: true,
        duplicate: true,
        appointment: {
          id: existing.id,
          tokenNumber: existing.token_number,
          publicTokenId: existing.public_token_id,
          clinicName: clinic.clinic_name,
        },
      };
    }

    const [serviceRows] = await connection.execute(
      `SELECT id, name, consultation_fee
       FROM services
       WHERE id = ?
         AND clinic_id = ?
         AND is_active = 1
       LIMIT 1`,
      [data.serviceId, clinicId],
    );

    if (!serviceRows.length) {
      await connection.rollback();

      return {
        success: false,
        status: 400,
        message: "Selected service is unavailable.",
      };
    }

    const service = serviceRows[0];

    const [sequenceRows] = await connection.execute(
      `SELECT online_tokens_issued
       FROM daily_sequences
       WHERE clinic_id = ?
         AND token_date = ?
       FOR UPDATE`,
      [clinicId, data.consultationDate],
    );

    const dailyLimit = Number(clinic.daily_online_limit);
    const issued = Number(sequenceRows[0].online_tokens_issued);

    if (
      !Number.isSafeInteger(dailyLimit) ||
      dailyLimit < 0 ||
      issued >= dailyLimit
    ) {
      await connection.rollback();

      return {
        success: false,
        status: 409,
        message: "Today's online booking limit has been reached.",
      };
    }

    const slot = await validateBookingSlot({
      connection,
      clinicId,
      date: data.consultationDate,
      time: data.consultationTime,
    });

    if (!slot.ok) {
      await connection.rollback();

      return {
        success: false,
        status: slot.status,
        code: slot.code,
        message: slot.message,
      };
    }

    const publicTokenId = randomBytes(32).toString("hex");

    const [result] = await connection.execute(
      `INSERT INTO tokens (
         clinic_id,
         service_id,
         token_number,
         public_token_id,
         patient_name,
         patient_phone,
         patient_email,
         booking_source,
         payment_status,
         paid_at,
         status,
         priority_level,
         token_date,
         consultation_time,
         slot_duration_minutes,
         idempotency_key,
         created_by,
         service_name_snapshot,
         consultation_fee,
         show_in_reception
       )
       VALUES (
         ?, ?, ?, ?, ?, ?, ?,
         'online', 'pending', NULL, 'pending_confirmation', 0,
         ?, ?, ?, ?, NULL, ?, ?, 1
       )`,
      [
        clinicId,
        service.id,
        slot.tokenNumber,
        publicTokenId,
        data.patientName,
        data.patientPhone,
        data.patientEmail || null,
        data.consultationDate,
        data.consultationTime,
        slot.durationMinutes,
        data.idempotencyKey,
        service.name,
        service.consultation_fee,
      ],
    );

    await connection.execute(
      `UPDATE daily_sequences
       SET last_token_number = GREATEST(last_token_number, ?),
           online_tokens_issued = online_tokens_issued + 1
       WHERE clinic_id = ?
         AND token_date = ?`,
      [
        slot.tokenNumber,
        clinicId,
        data.consultationDate,
      ],
    );

    await connection.execute(
      `INSERT INTO queue_events (
         clinic_id,
         token_id,
         user_id,
         event_type,
         old_status,
         new_status,
         event_details
       )
       VALUES (?, ?, NULL, 'token_created', NULL, 'pending_confirmation', ?)`,
      [
        clinicId,
        result.insertId,
        JSON.stringify({
          source: "online_booking",
          tokenNumber: slot.tokenNumber,
          serviceId: service.id,
          consultationTime: data.consultationTime,
        }),
      ],
    );

    await connection.commit();

    const appointment = {
      id: result.insertId,
      tokenNumber: slot.tokenNumber,
      publicTokenId,
      clinicName: clinic.clinic_name,
      patientName: data.patientName,
      patientEmail: data.patientEmail,
      consultationDate: data.consultationDate,
      consultationTime: data.consultationTime,
      serviceName: service.name,
      consultationFee: service.consultation_fee,
      status: "pending_confirmation",
      paymentStatus: "pending",
    };

    await sendAppointmentConfirmationEmail(appointment);

    return {
      success: true,
      duplicate: false,
      appointment,
    };
  } catch (error) {
    await connection.rollback();

    if (error.code === "ER_DUP_ENTRY") {
      return {
        success: false,
        status: 409,
        message: "This booking has already been submitted or this slot was just booked. Refresh availability and try again.",
      };
    }

    throw error;
  } finally {
    connection.release();
  }
}

export async function updateAppointment({
  clinicId,
  userId,
  ipAddress,
  appointmentId,
  data,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT *
       FROM tokens
       WHERE id = ?
         AND clinic_id = ?
         AND deleted_at IS NULL
       LIMIT 1
       FOR UPDATE`,
      [appointmentId, clinicId],
    );

    const current = rows[0];

    if (!current) {
      await connection.rollback();

      return {
        success: false,
        status: 404,
        message: "Appointment not found.",
      };
    }

    if (current.status !== "waiting") {
      await connection.rollback();

      return {
        success: false,
        status: 409,
        message: "Only waiting appointments can be edited.",
      };
    }

    const currentDate =
      typeof current.token_date === "string"
        ? current.token_date.slice(0, 10)
        : current.token_date.toISOString().slice(0, 10);

    const currentTime = String(current.consultation_time).slice(0, 5);

    if (
      data.consultationDate !== currentDate ||
      data.consultationTime !== currentTime
    ) {
      await connection.rollback();

      return {
        success: false,
        status: 409,
        code: "RESCHEDULE_NOT_ALLOWED",
        message: "Appointment date and time cannot be changed after token allocation. The existing token number must remain unchanged.",
      };
    }

    const [serviceRows] = await connection.execute(
      `SELECT id, name, consultation_fee
       FROM services
       WHERE id = ?
         AND clinic_id = ?
         AND is_active = 1
       LIMIT 1`,
      [data.serviceId, clinicId],
    );

    if (!serviceRows.length) {
      await connection.rollback();

      return {
        success: false,
        status: 400,
        message: "Selected service is unavailable.",
      };
    }

    const service = serviceRows[0];

    await connection.execute(
      `UPDATE tokens
       SET service_id = ?,
           patient_name = ?,
           patient_phone = ?,
           patient_email = ?,
           service_name_snapshot = ?,
           consultation_fee = ?,
           show_in_reception = ?
       WHERE id = ?
         AND clinic_id = ?
         AND status = 'waiting'
         AND deleted_at IS NULL`,
      [
        service.id,
        data.patientName,
        data.patientPhone,
        data.patientEmail,
        service.name,
        service.consultation_fee,
        data.showInReception ? 1 : 0,
        appointmentId,
        clinicId,
      ],
    );

    await createAuditLog({
      actorUserId: userId,
      clinicId,
      action: "appointment_updated",
      entityType: "token",
      entityId: appointmentId,
      details: {
        tokenNumber: current.token_number,
        consultationDate: currentDate,
        consultationTime: currentTime,
        showInReception: data.showInReception,
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      message: "Appointment updated successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteAppointment({
  clinicId,
  userId,
  ipAddress,
  appointmentId,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT id, status, booking_source, token_date
       FROM tokens
       WHERE id = ? AND clinic_id = ? AND deleted_at IS NULL
       LIMIT 1
       FOR UPDATE`,
      [appointmentId, clinicId],
    );

    if (!rows.length) {
      await connection.rollback();
      return {
        success: false,
        status: 404,
        message: "Appointment not found.",
      };
    }

    const current = rows[0];

    if (current.status === "in_service") {
      await connection.rollback();
      return {
        success: false,
        status: 409,
        message: "An appointment currently in service cannot be deleted.",
      };
    }

    const shouldCancel = ["pending_confirmation", "waiting", "called"].includes(
      current.status,
    );
    const restoreOnlineCapacity =
      current.booking_source === "online" &&
      current.status === "pending_confirmation";

    await connection.execute(
      `UPDATE tokens
       SET deleted_at = NOW(),
           cancelled_at = IF(
             status IN ('pending_confirmation', 'waiting', 'called'),
             NOW(),
             cancelled_at
           ),
           status = IF(
             status IN ('pending_confirmation', 'waiting', 'called'),
             'cancelled',
             status
           )
       WHERE id = ? AND clinic_id = ?`,
      [appointmentId, clinicId],
    );

    // Release one online booking slot only for an unactivated reservation.
    // Token numbers are never reused; only the daily capacity counter is restored.
    if (restoreOnlineCapacity) {
      await connection.execute(
        `UPDATE daily_sequences
         SET online_tokens_issued = GREATEST(online_tokens_issued - 1, 0)
         WHERE clinic_id = ? AND token_date = ?`,
        [clinicId, current.token_date],
      );
    }

    if (shouldCancel) {
      await connection.execute(
        `INSERT INTO queue_events (
          clinic_id, token_id, user_id, event_type,
          old_status, new_status, event_details
        )
        VALUES (?, ?, ?, 'token_cancelled', ?, 'cancelled', ?)`,
        [
          clinicId,
          appointmentId,
          userId,
          current.status,
          JSON.stringify({ source: "appointment_delete" }),
        ],
      );
    }

    await createAuditLog({
      actorUserId: userId,
      clinicId,
      action: "appointment_deleted",
      entityType: "token",
      entityId: appointmentId,
      details: { previousStatus: current.status },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      message: "Appointment deleted successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}


export async function confirmOnlineAppointment({
  clinicId,
  userId,
  ipAddress,
  appointmentId,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT id, booking_source, status, payment_status, token_number
       FROM tokens
       WHERE id = ?
         AND clinic_id = ?
         AND deleted_at IS NULL
       LIMIT 1
       FOR UPDATE`,
      [appointmentId, clinicId],
    );

    const appointment = rows[0];

    if (!appointment) {
      await connection.rollback();

      return {
        success: false,
        status: 404,
        message: "Appointment not found.",
      };
    }

    if (appointment.booking_source !== "online") {
      await connection.rollback();

      return {
        success: false,
        status: 400,
        message: "Only online appointments can use this confirmation.",
      };
    }

    if (
      appointment.status !== "pending_confirmation" ||
      appointment.payment_status !== "pending"
    ) {
      await connection.rollback();

      return {
        success: false,
        status: 409,
        message: "Appointment is not awaiting confirmation and payment.",
      };
    }

    await connection.execute(
      `UPDATE tokens
       SET status = 'waiting',
           payment_status = 'paid',
           paid_at = NOW(),
           confirmed_at = NOW()
       WHERE id = ?
         AND clinic_id = ?
         AND status = 'pending_confirmation'
         AND payment_status = 'pending'
         AND deleted_at IS NULL`,
      [appointmentId, clinicId],
    );

    await connection.execute(
      `INSERT INTO queue_events (
         clinic_id,
         token_id,
         user_id,
         event_type,
         old_status,
         new_status,
         event_details
       )
       VALUES (
         ?, ?, ?, 'online_booking_confirmed',
         'pending_confirmation', 'waiting', ?
       )`,
      [
        clinicId,
        appointmentId,
        userId,
        JSON.stringify({
          source: "online_booking",
          tokenNumber: appointment.token_number,
          paymentStatus: "paid",
        }),
      ],
    );

    await createAuditLog({
      actorUserId: userId,
      clinicId,
      action: "online_appointment_confirmed",
      entityType: "token",
      entityId: appointmentId,
      details: {
        tokenNumber: appointment.token_number,
        previousStatus: "pending_confirmation",
        newStatus: "waiting",
        paymentStatus: "paid",
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      message: "Online appointment confirmed successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

