import "server-only";

import { randomBytes } from "node:crypto";
import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";
import { sendEmail } from "@/services/emailService";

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
    `SELECT
       id,
       token_number,
       patient_name,
       service_name_snapshot,
       consultation_fee,
       DATE_FORMAT(token_date, '%Y-%m-%d') AS consultation_date,
       TIME_FORMAT(consultation_time, '%H:%i') AS consultation_time,
       status,
       payment_status
     FROM tokens
     WHERE clinic_id = ?
       AND idempotency_key = ?
       AND deleted_at IS NULL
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
    `SELECT id, name, consultation_fee
     FROM services
     WHERE id = ? AND clinic_id = ? AND is_active = 1
     LIMIT 1`,
    [serviceId, clinicId],
  );

  return rows[0] || null;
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

export async function createAppointment({ clinicId, userId, ipAddress, data }) {
  if (data.consultationDate < getClinicToday()) {
    return {
      success: false,
      status: 400,
      message: "Consultation date cannot be in the past.",
    };
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Fetch clinic name for the appointment receipt.
    const [clinicRows] = await connection.execute(
      `SELECT clinic_name
       FROM clinics
       WHERE id = ?
       LIMIT 1`,
      [clinicId],
    );

    if (!clinicRows.length) {
      throw new Error("Clinic not found.");
    }

    const clinicName = clinicRows[0].clinic_name;

    // Check idempotency before allocating a number.
    let existing = await getExistingIdempotent(
      connection,
      clinicId,
      data.idempotencyKey,
    );

    if (existing) {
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

    const [settings] = await connection.execute(
      `SELECT walkin_token_enabled
       FROM clinic_settings
       WHERE clinic_id = ?
       LIMIT 1`,
      [clinicId],
    );

    if (!settings.length || !settings[0].walkin_token_enabled) {
      await connection.rollback();

      return {
        success: false,
        status: 403,
        message: "Walk-in token generation is currently disabled.",
      };
    }

    const service = await getActiveService(
      connection,
      clinicId,
      data.serviceId,
    );

    if (!service) {
      await connection.rollback();

      return {
        success: false,
        status: 400,
        message: "Selected service is unavailable.",
      };
    }

    // Recheck after acquiring the transaction's sequence lock.
    existing = await getExistingIdempotent(
      connection,
      clinicId,
      data.idempotencyKey,
    );

    if (existing) {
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

    const tokenNumber = await allocateTokenNumber(
      connection,
      clinicId,
      data.consultationDate,
    );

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
    idempotency_key,
    created_by,
    service_name_snapshot,
    consultation_fee,
    show_in_reception
  )
  VALUES (
    ?, ?, ?, ?, ?, ?, ?,
    'walkin', 'paid', NOW(), 'waiting', 0,
    ?, ?, ?, ?, ?, ?, 1
  )`,
  [
    clinicId,
    service.id,
    tokenNumber,
    publicTokenId,
    data.patientName,
    data.patientPhone,
    data.patientEmail,
    data.consultationDate,
    data.consultationTime,
    data.idempotencyKey,
    userId,
    service.name,
    service.consultation_fee,
  ],
);


    await connection.execute(
      `INSERT INTO queue_events (
        clinic_id, token_id, user_id, event_type,
        old_status, new_status, event_details
      )
      VALUES (?, ?, ?, 'token_created', NULL, 'waiting', ?)`,
      [
        clinicId,
        result.insertId,
        userId,
        JSON.stringify({
          source: "appointment",
          tokenNumber,
          serviceId: service.id,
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
        tokenNumber,
        serviceId: service.id,
        consultationDate: data.consultationDate,
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      duplicate: false,
      appointment: {
        id: result.insertId,
        tokenNumber,
        publicTokenId,
        clinicName,
        patientName: data.patientName,
        consultationDate: data.consultationDate,
        consultationTime: data.consultationTime,
        serviceName: service.name,
        consultationFee: service.consultation_fee,
      },
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}


async function sendOnlineBookingEmail(appointment) {
  const {
    patientEmail,
    patientName,
    clinicName,
    tokenNumber,
    consultationDate,
    consultationTime,
    serviceName,
    consultationFee,
  } = appointment;

  if (!patientEmail) {
    return false;
  }

  await sendEmail({
    to: patientEmail,
    fromName: "Queuely",
    subject: `Appointment Confirmed - Token #${tokenNumber}`,

    text: `
Hello ${patientName},

Your appointment has been successfully booked with ${clinicName}.

APPOINTMENT DETAILS

Clinic: ${clinicName}
Token Number: #${tokenNumber}
Service: ${serviceName}
Date: ${consultationDate}
Time: ${consultationTime}
Consultation Fee: PKR ${consultationFee}

IMPORTANT RECEPTION INSTRUCTIONS

Your appointment booking is confirmed.

Please arrive at the clinic reception at least 5 minutes before your scheduled appointment time.

Complete your payment at the reception. Once your payment is verified by the receptionist, your token will be activated and added to the live clinic queue.

After activation, you will be able to track your token and queue position.

Thank you for choosing Queuely.

Queuely
Skip the queue, not the doctor.
    `.trim(),

    html: `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:30px;background:#f1f5f9;font-family:Arial,sans-serif;">
          <div style="max-width:520px;margin:auto;background:#ffffff;border-radius:16px;padding:32px;">

            <h1 style="color:#2563eb;margin-bottom:8px;">Queuely</h1>

            <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:16px;margin:22px 0;">
              <h2 style="color:#047857;margin:0;font-size:21px;">
                Appointment Confirmed!
              </h2>
              <p style="color:#065f46;margin:8px 0 0;line-height:1.6;">
                Your appointment has been successfully booked.
              </p>
            </div>

            <p style="color:#334155;">Hello ${escapeHtml(patientName)},</p>

            <p style="color:#334155;line-height:1.6;">
              Your appointment with <strong>${escapeHtml(clinicName)}</strong>
              has been confirmed.
            </p>

            <div style="background:#eff6ff;border:1px solid #dbeafe;padding:20px;border-radius:12px;margin:20px 0;">

              <p style="color:#64748b;font-size:12px;font-weight:bold;letter-spacing:1px;text-align:center;margin:0;">
                YOUR TOKEN NUMBER
              </p>

              <h1 style="color:#2563eb;text-align:center;font-size:38px;margin:10px 0 18px;">
                #${escapeHtml(tokenNumber)}
              </h1>

              <hr style="border:none;border-top:1px solid #dbeafe;">

              <p><strong>Clinic:</strong> ${escapeHtml(clinicName)}</p>
              <p><strong>Patient:</strong> ${escapeHtml(patientName)}</p>
              <p><strong>Service:</strong> ${escapeHtml(serviceName)}</p>
              <p><strong>Date:</strong> ${escapeHtml(consultationDate)}</p>
              <p><strong>Time:</strong> ${escapeHtml(consultationTime)}</p>
              <p><strong>Consultation Fee:</strong> PKR ${escapeHtml(consultationFee)}</p>
            </div>

            <div style="background:#ecfeff;border:1px solid #a5f3fc;border-radius:12px;padding:20px;margin-top:22px;">

              <h3 style="color:#155e75;margin-top:0;">
                Important Reception Instructions
              </h3>

              <p style="color:#164e63;line-height:1.7;">
                Your appointment booking is confirmed.
              </p>

              <p style="color:#164e63;line-height:1.7;">
                Please arrive at the clinic reception at least
                <strong>5 minutes before your scheduled appointment time.</strong>
              </p>

              <p style="color:#164e63;line-height:1.7;">
                Complete your payment at the reception. Once your payment
                is verified by the receptionist, your token will be
                activated and added to the live clinic queue.
              </p>

              <p style="color:#164e63;line-height:1.7;margin-bottom:0;">
                After activation, you will be able to track your token
                and queue position.
              </p>

            </div>

            <hr style="border:none;border-top:1px solid #e2e8f0;margin:25px 0;">

            <p style="color:#64748b;font-size:12px;line-height:1.6;">
              Thank you for choosing Queuely.<br>
              <strong>Queuely — Skip the queue, not the doctor.</strong>
            </p>

          </div>
        </body>
      </html>
    `,
  });

  return true;
}



export async function createOnlineAppointment({ clinicSlug, ipAddress, data }) {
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

  if (data.consultationDate < getClinicToday()) {
    return {
      success: false,
      status: 400,
      message: "Consultation date cannot be in the past.",
    };
  }

  const connection = await pool.getConnection();
  let connectionReleased = false;

  try {
    await connection.beginTransaction();

    const [clinicRows] = await connection.execute(
      `SELECT
         c.id,
         c.clinic_name,
         s.online_token_enabled,
         s.daily_online_limit
       FROM clinics c
       INNER JOIN clinic_settings s ON s.clinic_id = c.id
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

    if (!clinic.online_token_enabled) {
      await connection.rollback();

      return {
        success: false,
        status: 403,
        message: "Online appointment booking is currently disabled.",
      };
    }

    const clinicId = clinic.id;

    let existing = await getExistingIdempotent(
      connection,
      clinicId,
      data.idempotencyKey,
    );

    if (existing) {
      await connection.commit();

      return {
        success: true,
        duplicate: true,
        appointment: {
          id: existing.id,
          tokenNumber: existing.token_number,
          clinicName: clinic.clinic_name,
          patientName: existing.patient_name,
          consultationDate: existing.consultation_date,
          consultationTime: existing.consultation_time,
          serviceName: existing.service_name_snapshot,
          consultationFee: existing.consultation_fee,
          status: existing.status,
          paymentStatus: existing.payment_status,
        },
      };
    }

    const service = await getActiveService(
      connection,
      clinicId,
      data.serviceId,
    );

    if (!service) {
      await connection.rollback();

      return {
        success: false,
        status: 400,
        message: "Selected service is unavailable.",
      };
    }

    await connection.execute(
      `INSERT INTO daily_sequences (
         clinic_id,
         token_date,
         last_token_number,
         online_tokens_issued
       )
       VALUES (?, ?, 0, 0)
       ON DUPLICATE KEY UPDATE clinic_id = VALUES(clinic_id)`,
      [clinicId, data.consultationDate],
    );

    const [sequenceRows] = await connection.execute(
      `SELECT last_token_number, online_tokens_issued
       FROM daily_sequences
       WHERE clinic_id = ? AND token_date = ?
       FOR UPDATE`,
      [clinicId, data.consultationDate],
    );

    const sequence = sequenceRows[0];
    const dailyLimit = Number(clinic.daily_online_limit);
    const issued = Number(sequence.online_tokens_issued);

    existing = await getExistingIdempotent(
      connection,
      clinicId,
      data.idempotencyKey,
    );

    if (existing) {
      await connection.commit();

      return {
        success: true,
        duplicate: true,
        appointment: {
          id: existing.id,
          tokenNumber: existing.token_number,
          clinicName: clinic.clinic_name,
          patientName: existing.patient_name,
          consultationDate: existing.consultation_date,
          consultationTime: existing.consultation_time,
          serviceName: existing.service_name_snapshot,
          consultationFee: existing.consultation_fee,
          status: existing.status,
          paymentStatus: existing.payment_status,
        },
      };
    }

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

    const tokenNumber = await allocateTokenNumber(
      connection,
      clinicId,
      data.consultationDate,
    );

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
         idempotency_key,
         created_by,
         service_name_snapshot,
         consultation_fee,
         show_in_reception
       )
       VALUES (
         ?, ?, ?, ?, ?, ?, ?,
         'online', 'pending', NULL, 'pending_confirmation', 0,
         ?, ?, ?, NULL, ?, ?, 1
       )`,
      [
        clinicId,
        service.id,
        tokenNumber,
        publicTokenId,
        data.patientName,
        data.patientPhone,
        data.patientEmail || null,
        data.consultationDate,
        data.consultationTime,
        data.idempotencyKey,
        service.name,
        service.consultation_fee,
      ],
    );

    await connection.execute(
      `UPDATE daily_sequences
       SET online_tokens_issued = online_tokens_issued + 1
       WHERE clinic_id = ? AND token_date = ?`,
      [clinicId, data.consultationDate],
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
          tokenNumber,
          serviceId: service.id,
        }),
      ],
    );

    await createAuditLog({
      actorUserId: null,
      clinicId,
      action: "online_appointment_created",
      entityType: "token",
      entityId: result.insertId,
      details: {
        tokenNumber,
        serviceId: service.id,
        consultationDate: data.consultationDate,
        source: "online_booking",
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    const appointment = {
      id: result.insertId,
      publicTokenId,
      tokenNumber,
      clinicName: clinic.clinic_name,
      patientName: data.patientName,
      patientEmail: data.patientEmail || null,
      consultationDate: data.consultationDate,
      consultationTime: data.consultationTime,
      serviceName: service.name,
      consultationFee: service.consultation_fee,
      status: "pending_confirmation",
      paymentStatus: "pending",
    };

    // Release the database connection before contacting SMTP.
    connection.release();
    connectionReleased = true;

    let emailSent = false;

    if (appointment.patientEmail) {
      try {
        emailSent = await sendOnlineBookingEmail(appointment);
      } catch (emailError) {
        console.error(
          "Online booking confirmation email failed:",
          emailError.message,
        );
      }
    }

   return {
  success: true,
  duplicate: false,
  emailSent,
  appointment: {
    id: appointment.id,
    tokenNumber: appointment.tokenNumber,
    clinicName: appointment.clinicName,
    patientName: appointment.patientName,
    consultationDate: appointment.consultationDate,
    consultationTime: appointment.consultationTime,
    serviceName: appointment.serviceName,
    consultationFee: appointment.consultationFee,
    status: appointment.status,
    paymentStatus: appointment.paymentStatus,
  },
};
  } catch (error) {
    if (!connectionReleased) {
      await connection.rollback();
    }

    throw error;
  } finally {
    if (!connectionReleased) {
      connection.release();
    }
  }
}


export async function updateAppointment({
  clinicId,
  userId,
  ipAddress,
  appointmentId,
  data,
}) {
  if (data.consultationDate < getClinicToday()) {
    return {
      success: false,
      status: 400,
      message: "Consultation date cannot be in the past.",
    };
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT *
       FROM tokens
       WHERE id = ? AND clinic_id = ? AND deleted_at IS NULL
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

    const service = await getActiveService(
      connection,
      clinicId,
      data.serviceId,
    );

    if (!service) {
      await connection.rollback();
      return {
        success: false,
        status: 400,
        message: "Selected service is unavailable.",
      };
    }

    let tokenNumber = current.token_number;

    if (
      data.consultationDate !== current.token_date.toISOString().slice(0, 10)
    ) {
      tokenNumber = await allocateTokenNumber(
        connection,
        clinicId,
        data.consultationDate,
      );
    }

    await connection.execute(
      `UPDATE tokens
       SET service_id = ?,
           token_number = ?,
           token_date = ?,
           consultation_time = ?,
           patient_name = ?,
           patient_phone = ?,
           patient_email = ?,
           service_name_snapshot = ?,
           consultation_fee = ?,
           show_in_reception = ?
       WHERE id = ? AND clinic_id = ?`,
      [
        service.id,
        tokenNumber,
        data.consultationDate,
        data.consultationTime,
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
        tokenNumber,
        consultationDate: data.consultationDate,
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
      `SELECT id, status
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

    const shouldCancel = ["waiting", "called"].includes(current.status);

    await connection.execute(
      `UPDATE tokens
       SET deleted_at = NOW(),
           status = IF(status IN ('waiting', 'called'), 'cancelled', status),
           cancelled_at = IF(status IN ('waiting', 'called'), NOW(), cancelled_at)
       WHERE id = ? AND clinic_id = ?`,
      [appointmentId, clinicId],
    );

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

