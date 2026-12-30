import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { createAuditLog } from "@/lib/audit-log";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

export const runtime = "nodejs";

const MAX_BODY_SIZE = 16 * 1024;
const DAYS_IN_WEEK = 7;

function jsonError(message, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

function isBoolean(value) {
  return typeof value === "boolean";
}

function isValidTime(value) {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function validatePayload(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "Invalid request data.";
  }

  const { clinic, queue, branding, hours } = data;

  if (!clinic || typeof clinic !== "object") {
    return "Clinic information is required.";
  }

  const fields = [
    ["clinicName", 150],
    ["doctorName", 150],
    ["phone", 30],
    ["email", 254],
    ["address", 255],
  ];

  for (const [field, maxLength] of fields) {
    if (
      typeof clinic[field] !== "string" ||
      clinic[field].trim().length > maxLength
    ) {
      return `Invalid ${field}.`;
    }
  }

  if (
    !clinic.clinicName.trim() ||
    !clinic.doctorName.trim() ||
    !clinic.phone.trim()
  ) {
    return "Clinic name, doctor name and phone are required.";
  }

  if (
    clinic.email.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clinic.email.trim())
  ) {
    return "Please enter a valid email address.";
  }

  if (!queue || typeof queue !== "object") {
    return "Queue preferences are required.";
  }

  const avgTime = Number(queue.avgTime);
  const dailyLimit = Number(queue.dailyLimit);
  const delayMinutes = Number(queue.delayMinutes);

  if (!Number.isInteger(avgTime) || avgTime < 1 || avgTime > 240) {
    return "Average patient time must be between 1 and 240 minutes.";
  }

  if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 10000) {
    return "Daily online limit must be between 1 and 10000.";
  }

  if (
    !Number.isInteger(delayMinutes) ||
    delayMinutes < 0 ||
    delayMinutes > 1440
  ) {
    return "Delay must be between 0 and 1440 minutes.";
  }

  const booleanFields = [
    "onlineEnabled",
    "walkinEnabled",
    "isOpen",
    "queuePaused",
  ];

  if (!booleanFields.every((field) => isBoolean(queue[field]))) {
    return "Invalid queue preference values.";
  }

  if (!isBoolean(branding)) {
    return "Invalid branding preference.";
  }

  if (!Array.isArray(hours) || hours.length !== DAYS_IN_WEEK) {
    return "Exactly seven business-hour entries are required.";
  }

  const seenDays = new Set();

  for (const day of hours) {
    if (
      !day ||
      !Number.isInteger(day.dayNumber) ||
      day.dayNumber < 1 ||
      day.dayNumber > 7 ||
      seenDays.has(day.dayNumber) ||
      !isBoolean(day.enabled)
    ) {
      return "Invalid business hours configuration.";
    }

    seenDays.add(day.dayNumber);

    if (day.enabled) {
      if (
        !isValidTime(day.open) ||
        !isValidTime(day.close) ||
        day.open >= day.close
      ) {
        return "Working days must have valid opening and closing times.";
      }
    }
  }

  return null;
}

export async function GET() {
  try {
    const user = await requireRole([ROLES.CLINIC_OWNER]);

    if (!user.clinicId) {
      return jsonError("Clinic account is not configured.", 403);
    }

    const [clinicRows] = await pool.execute(
      `SELECT
        c.clinic_name,
        c.doctor_name,
        c.phone,
        c.email,
        c.address,
        s.avg_time_per_patient,
        s.daily_online_limit,
        s.online_token_enabled,
        s.walkin_token_enabled,
        s.is_open,
        s.queue_paused,
        s.delay_minutes,
        s.timezone,
        s.show_queuely_branding
       FROM clinics c
       INNER JOIN clinic_settings s ON s.clinic_id = c.id
       WHERE c.id = ?
         AND c.archived_at IS NULL
       LIMIT 1`,
      [user.clinicId],
    );

    if (clinicRows.length === 0) {
      return jsonError("Clinic settings were not found.", 404);
    }

    const [hourRows] = await pool.execute(
      `SELECT
        day_of_week,
        opening_time,
        closing_time,
        is_working_day
       FROM clinic_business_hours
       WHERE clinic_id = ?
       ORDER BY day_of_week ASC`,
      [user.clinicId],
    );

    const clinic = clinicRows[0];

    const hoursByDay = new Map(
      hourRows.map((item) => [
        Number(item.day_of_week),
        {
          dayNumber: Number(item.day_of_week),
          enabled: Boolean(item.is_working_day),
          open: item.opening_time ? String(item.opening_time).slice(0, 5) : "",
          close: item.closing_time ? String(item.closing_time).slice(0, 5) : "",
        },
      ]),
    );

    const defaultDays = [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ];

    return NextResponse.json(
      {
        success: true,
        data: {
          clinic: {
            clinicName: clinic.clinic_name,
            doctorName: clinic.doctor_name,
            phone: clinic.phone,
            email: clinic.email || "",
            address: clinic.address || "",
          },
          queue: {
            avgTime: clinic.avg_time_per_patient,
            dailyLimit: clinic.daily_online_limit,
            onlineEnabled: Boolean(clinic.online_token_enabled),
            walkinEnabled: Boolean(clinic.walkin_token_enabled),
            isOpen: Boolean(clinic.is_open),
            queuePaused: Boolean(clinic.queue_paused),
            delayMinutes: clinic.delay_minutes,
            timezone: clinic.timezone,
          },
          branding: Boolean(clinic.show_queuely_branding),
          hours: defaultDays.map((day, index) => ({
            day,
            ...(hoursByDay.get(index + 1) || {
              dayNumber: index + 1,
              enabled: false,
              open: "",
              close: "",
            }),
          })),
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return jsonError(error.message, error.status);
    }

    console.error("Clinic settings fetch failed:", error.message);
    return jsonError("Unable to load clinic settings.", 500);
  }
}

export async function PUT(request) {
  let connection;

  try {
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin) {
      return jsonError("Request not allowed.", 403);
    }

    const user = await requireRole([ROLES.CLINIC_OWNER]);

    if (!user.clinicId) {
      return jsonError("Clinic account is not configured.", 403);
    }

    const rateLimit = await checkRateLimit({
      identifier: `clinic-settings-update:${user.id}:${getClientIp(request)}`,
      limit: 10,
      windowSeconds: 900,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many requests. Please try again later.",
        },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const contentType = request.headers.get("content-type") || "";

    if (!contentType.toLowerCase().includes("application/json")) {
      return jsonError("Content-Type must be application/json.", 415);
    }

    const contentLength = Number(request.headers.get("content-length") || 0);

    if (contentLength > MAX_BODY_SIZE) {
      return jsonError("Request is too large.", 413);
    }

    const rawBody = await request.text();

    if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_SIZE) {
      return jsonError("Request is too large.", 413);
    }

    let data;

    try {
      data = JSON.parse(rawBody);
    } catch {
      return jsonError("Invalid JSON request.");
    }

    const validationError = validatePayload(data);

    if (validationError) {
      return jsonError(validationError);
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const clinicId = user.clinicId;

    const [clinicResult] = await connection.execute(
      `UPDATE clinics
       SET clinic_name = ?,
           doctor_name = ?,
           phone = ?,
           email = ?,
           address = ?
       WHERE id = ?
         AND archived_at IS NULL`,
      [
        data.clinic.clinicName.trim(),
        data.clinic.doctorName.trim(),
        data.clinic.phone.trim(),
        data.clinic.email.trim() || null,
        data.clinic.address.trim() || null,
        clinicId,
      ],
    );

    if (clinicResult.affectedRows === 0) {
      const [existing] = await connection.execute(
        `SELECT id FROM clinics
         WHERE id = ? AND archived_at IS NULL
         LIMIT 1`,
        [clinicId],
      );

      if (existing.length === 0) {
        throw new Error("Clinic record not found.");
      }
    }

    await connection.execute(
      `UPDATE clinic_settings
       SET avg_time_per_patient = ?,
           daily_online_limit = ?,
           online_token_enabled = ?,
           walkin_token_enabled = ?,
           is_open = ?,
           queue_paused = ?,
           delay_minutes = ?,
           show_queuely_branding = ?
       WHERE clinic_id = ?`,
      [
        Number(data.queue.avgTime),
        Number(data.queue.dailyLimit),
        Number(data.queue.onlineEnabled),
        Number(data.queue.walkinEnabled),
        Number(data.queue.isOpen),
        Number(data.queue.queuePaused),
        Number(data.queue.delayMinutes),
        Number(data.branding),
        clinicId,
      ],
    );

    for (const day of data.hours) {
      await connection.execute(
        `INSERT INTO clinic_business_hours (
          clinic_id,
          day_of_week,
          opening_time,
          closing_time,
          is_working_day
        )
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          opening_time = VALUES(opening_time),
          closing_time = VALUES(closing_time),
          is_working_day = VALUES(is_working_day)`,
        [
          clinicId,
          day.dayNumber,
          day.enabled ? `${day.open}:00` : null,
          day.enabled ? `${day.close}:00` : null,
          Number(day.enabled),
        ],
      );
    }

    await createAuditLog({
      actorUserId: user.id,
      clinicId,
      action: "clinic_settings_updated",
      entityType: "clinic_settings",
      entityId: clinicId,
      details: {
        updatedSections: [
          "clinic_information",
          "business_hours",
          "queue_preferences",
          "branding",
        ],
      },
      connection,
    });

    await connection.commit();

    return NextResponse.json({
      success: true,
      message: "Clinic settings saved successfully.",
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Settings rollback failed:", rollbackError.message);
      }
    }

    if (error instanceof AuthorizationError) {
      return jsonError(error.message, error.status);
    }

    console.error("Clinic settings save failed:", error.message);
    return jsonError("Unable to save clinic settings.", 500);
  } finally {
    connection?.release();
  }
}
