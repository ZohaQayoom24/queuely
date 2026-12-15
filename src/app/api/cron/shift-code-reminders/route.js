import "server-only";

import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import pool from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getLocalDateTime(timeZone) {
  let formatter;

  try {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    });
  } catch {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Karachi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    });
  }

  const parts = Object.fromEntries(
    formatter.formatToParts(new Date()).map((part) => [part.type, part.value]),
  );

  const weekdays = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: weekdays[parts.weekday],
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function timeToMinutes(time) {
  if (!time) return null;

  const [hours, minutes] = String(time).split(":").map(Number);

  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    return null;
  }

  return hours * 60 + minutes;
}


function createTransport() {
  const {
    QUEUELY_SMTP_HOST,
    QUEUELY_SMTP_PORT,
    QUEUELY_SMTP_SECURE,
    QUEUELY_SMTP_USER,
    QUEUELY_SMTP_PASSWORD,
  } = process.env;

  if (
    !QUEUELY_SMTP_HOST ||
    !QUEUELY_SMTP_PORT ||
    !QUEUELY_SMTP_USER ||
    !QUEUELY_SMTP_PASSWORD
  ) {
    throw new Error("Queuely SMTP environment configuration is missing.");
  }

  const port = Number(QUEUELY_SMTP_PORT);

  if (!Number.isInteger(port) || port <= 0) {
    throw new Error("Invalid Queuely SMTP port.");
  }

  return nodemailer.createTransport({
    host: QUEUELY_SMTP_HOST,
    port,
    secure:
      QUEUELY_SMTP_SECURE === "true" ||
      (QUEUELY_SMTP_SECURE === undefined && port === 465),
    auth: {
      user: QUEUELY_SMTP_USER,
      pass: QUEUELY_SMTP_PASSWORD,
    },
  });
}

function createReminderEmail({
  ownerName,
  receptionistName,
  clinicName,
  closingTime,
}) {
  const subject = `Action required: ${receptionistName}'s shift code is still active`;

  const text = `
Hello ${ownerName || "Clinic Owner"},

The clinic's configured closing time was ${closingTime}.

It has been more than 10 minutes since closing, but the shift code for ${receptionistName} is still active.

Please open Queuely and deactivate the receptionist's shift code if it is no longer needed.

Clinic: ${clinicName}

This is an automated reminder from Queuely.
`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#0f172a">
      <h2 style="color:#2563eb">Queuely — Shift Code Reminder</h2>
      <p>Hello ${escapeHtml(ownerName || "Clinic Owner")},</p>
      <p>Your clinic's configured closing time was
        <strong>${escapeHtml(closingTime)}</strong>.
      </p>
      <p>More than 10 minutes have passed, but the shift code for
        <strong>${escapeHtml(receptionistName)}</strong>
        is still active.
      </p>
      <p>Please sign in to Queuely and deactivate the code if it is no longer needed.</p>
      <p><strong>Clinic:</strong> ${escapeHtml(clinicName)}</p>
      <hr />
      <small>This is an automated reminder from Queuely.</small>
    </div>
  `;

  return { subject, text, html };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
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

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (!secret || authorization !== `Bearer ${secret}`) {
    return NextResponse.json(
      { success: false, message: "Unauthorized." },
      { status: 401 },
    );
  }

  let transporter;

  try {
    transporter = createTransport();

    // Only active codes that have not received a reminder.
    const [codes] = await pool.execute(
      `SELECT
        sc.id AS shift_code_id,
        sc.user_id,
        DATE_FORMAT(sc.valid_for_date, '%Y-%m-%d') AS valid_for_date,
        r.name AS receptionist_name,
        o.name AS owner_name,
        o.email AS owner_email,
        c.id AS clinic_id,
        c.clinic_name,
        COALESCE(cs.timezone, 'Asia/Karachi') AS timezone
       FROM receptionist_shift_codes sc
       INNER JOIN users r
         ON r.id = sc.user_id
        AND r.role = 'receptionist'
        AND r.is_active = 1
       INNER JOIN clinics c
         ON c.id = r.clinic_id
        AND c.is_active = 1
        AND c.archived_at IS NULL
       INNER JOIN users o
         ON o.clinic_id = c.id
        AND o.role = 'owner'
        AND o.is_active = 1
       LEFT JOIN clinic_settings cs
         ON cs.clinic_id = c.id
       WHERE sc.deactivated_at IS NULL
         AND sc.reminder_sent_at IS NULL`,
    );

    let sent = 0;
    let skipped = 0;
    const errors = [];

    for (const code of codes) {
      try {
        const local = getLocalDateTime(code.timezone);

        // A shift code is valid for its own local calendar date.
        if (code.valid_for_date !== local.date) {
          skipped++;
          continue;
        }

        const [hoursRows] = await pool.execute(
          `SELECT
            is_working_day,
            TIME_FORMAT(closing_time, '%H:%i:%s') AS closing_time
           FROM clinic_business_hours
           WHERE clinic_id = ?
             AND day_of_week = ?
           LIMIT 1`,
          [code.clinic_id, local.weekday],
        );

        const hours = hoursRows[0];

        if (!hours || !hours.is_working_day || !hours.closing_time) {
          skipped++;
          continue;
        }

        const closingMinutes = timeToMinutes(hours.closing_time);

        if (closingMinutes === null) {
          skipped++;
          continue;
        }

        // Do not send before 10 minutes after closing.
        if (local.minutes < closingMinutes + 10) {
          skipped++;
          continue;
        }

        // Claim the reminder before sending to prevent duplicate cron runs.
        const [claim] = await pool.execute(
          `UPDATE receptionist_shift_codes
           SET reminder_sent_at = NOW()
           WHERE id = ?
             AND deactivated_at IS NULL
             AND reminder_sent_at IS NULL`,
          [code.shift_code_id],
        );

        if (claim.affectedRows !== 1) {
          skipped++;
          continue;
        }

        try {
          const email = createReminderEmail({
            ownerName: code.owner_name,
            receptionistName: code.receptionist_name,
            clinicName: code.clinic_name,
            closingTime: hours.closing_time,
          });

          await transporter.sendMail({
            from: process.env.QUEUELY_SMTP_USER,
            to: code.owner_email,
            ...email,
          });

          sent++;
        } catch (emailError) {
          // Allow a later cron run to retry if sending failed.
          await pool.execute(
            `UPDATE receptionist_shift_codes
             SET reminder_sent_at = NULL
             WHERE id = ?
               AND deactivated_at IS NULL`,
            [code.shift_code_id],
          );

          throw emailError;
        }
      } catch (error) {
        console.error(
          `Shift reminder failed for code ${code.shift_code_id}:`,
          error.message,
        );

        errors.push({
          shiftCodeId: code.shift_code_id,
          message: "Reminder processing failed.",
        });
      }
    }

    return NextResponse.json({
      success: true,
      sent,
      skipped,
      failed: errors.length,
      errors,
    });
  } catch (error) {
    console.error("Shift reminder cron failed:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Reminder processing failed.",
      },
      { status: 500 },
    );
  } finally {
    transporter?.close();
  }
}
