import "server-only";

import pool from "@/lib/db";
import { requireClinicAccess } from "@/lib/tenant";

function getClinicDate(timeZone) {
  const now = new Date();

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function getDateLabel(timeZone) {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone,
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export async function getClinicOwnerDashboardData() {
  const { clinicId } = await requireClinicAccess();

  const [clinicRows] = await pool.execute(
    `SELECT
       c.clinic_name AS clinicName,
       c.doctor_name AS doctorName,
       cs.avg_time_per_patient AS avgTimePerPatient,
       cs.daily_online_limit AS dailyOnlineLimit,
       cs.online_token_enabled AS onlineTokenEnabled,
       cs.walkin_token_enabled AS walkinTokenEnabled,
       cs.is_open AS isOpen,
       cs.queue_paused AS queuePaused,
       cs.delay_minutes AS delayMinutes,
       cs.timezone
     FROM clinics c
     INNER JOIN clinic_settings cs
       ON cs.clinic_id = c.id
     WHERE c.id = ?
       AND c.is_active = 1
       AND c.archived_at IS NULL
     LIMIT 1`,
    [clinicId],
  );

  if (clinicRows.length === 0) {
    throw new Error("Clinic dashboard settings were not found.");
  }

  const clinic = clinicRows[0];

  let timeZone = clinic.timezone || "Asia/Karachi";

  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
  } catch {
    timeZone = "Asia/Karachi";
  }

  const tokenDate = getClinicDate(timeZone);

  const [statRows] = await pool.execute(
    `SELECT
       COUNT(*) AS totalTokens,

       SUM(
         CASE WHEN status = 'waiting'
         THEN 1 ELSE 0 END
       ) AS waitingTokens,

       SUM(
         CASE WHEN status IN ('called', 'in_service')
         THEN 1 ELSE 0 END
       ) AS inProgressTokens,

       SUM(
         CASE WHEN status = 'completed'
         THEN 1 ELSE 0 END
       ) AS completedTokens,

       SUM(
         CASE WHEN booking_source = 'online'
         THEN 1 ELSE 0 END
       ) AS onlineTokens,

       SUM(
         CASE WHEN booking_source = 'walkin'
         THEN 1 ELSE 0 END
       ) AS walkinTokens

     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?`,
    [clinicId, tokenDate],
  );

  const [recentRows] = await pool.execute(
    `SELECT
       id,
       token_number AS tokenNumber,
       patient_name AS patientName,
       booking_source AS bookingSource,
       status,
       priority_level AS priorityLevel
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 8`,
    [clinicId, tokenDate],
  );

  const stats = statRows[0];

  return {
    clinic: {
      clinicName: clinic.clinicName,
      doctorName: clinic.doctorName,
      avgTimePerPatient: toNumber(clinic.avgTimePerPatient),
      dailyOnlineLimit: toNumber(clinic.dailyOnlineLimit),
      onlineTokenEnabled: Number(clinic.onlineTokenEnabled) === 1,
      walkinTokenEnabled: Number(clinic.walkinTokenEnabled) === 1,
      isOpen: Number(clinic.isOpen) === 1,
      queuePaused: Number(clinic.queuePaused) === 1,
      delayMinutes: toNumber(clinic.delayMinutes),
      timezone: timeZone,
    },

    dateLabel: getDateLabel(timeZone),

    stats: {
      totalTokens: toNumber(stats.totalTokens),
      waitingTokens: toNumber(stats.waitingTokens),
      inProgressTokens: toNumber(stats.inProgressTokens),
      completedTokens: toNumber(stats.completedTokens),
      onlineTokens: toNumber(stats.onlineTokens),
      walkinTokens: toNumber(stats.walkinTokens),
    },

    recentTokens: recentRows.map((token) => ({
      id: Number(token.id),
      tokenNumber: Number(token.tokenNumber),
      patientName: token.patientName,
      bookingSource: token.bookingSource,
      status: token.status,
      priorityLevel: Number(token.priorityLevel),
    })),
  };
}
