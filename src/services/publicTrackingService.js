
import "server-only";

import pool from "@/lib/db";

function getClinicDate(timeZone = "Asia/Karachi") {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function safeToken(token) {
  return {
    tokenNumber: Number(token.token_number),
    status: token.status,
  };
}

export async function getPublicTokenTracking({
  clinicSlug,
  tokenNumber,
  phoneLastFour,
}) {
  if (
    typeof clinicSlug !== "string" ||
    !/^[a-zA-Z0-9-]{1,100}$/.test(clinicSlug) ||
    !Number.isSafeInteger(Number(tokenNumber)) ||
    Number(tokenNumber) < 1 ||
    typeof phoneLastFour !== "string" ||
    !/^\d{4}$/.test(phoneLastFour)
  ) {
    return null;
  }

  const [clinicRows] = await pool.execute(
    `SELECT c.id, s.avg_time_per_patient, s.delay_minutes,
            s.timezone, s.is_open, s.queue_paused
     FROM clinics c
     INNER JOIN clinic_settings s ON s.clinic_id = c.id
     WHERE c.slug = ?
       AND c.is_active = 1
       AND c.archived_at IS NULL
     LIMIT 1`,
    [clinicSlug],
  );

  if (!clinicRows.length) return null;

  const clinic = clinicRows[0];
  const clinicId = clinic.id;
  const tokenDate = getClinicDate(clinic.timezone);

  const [targetRows] = await pool.execute(
    `SELECT id, token_number, status, payment_status,
            priority_level, created_at
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?
       AND token_number = ?
       AND RIGHT(patient_phone, 4) = ?
       AND payment_status = 'paid'
       AND status <> 'pending_confirmation'
       AND deleted_at IS NULL
     LIMIT 1`,
    [clinicId, tokenDate, Number(tokenNumber), phoneLastFour],
  );

  if (!targetRows.length) return null;

  const target = targetRows[0];

  const [queueRows] = await pool.execute(
    `SELECT id, token_number, status, priority_level,
            created_at, called_at, started_at, completed_at
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?
       AND payment_status = 'paid'
       AND deleted_at IS NULL
       AND status IN (
         'waiting', 'called', 'in_service',
         'completed', 'skipped', 'cancelled'
       )
     ORDER BY
       CASE status
         WHEN 'in_service' THEN 1
         WHEN 'called' THEN 2
         WHEN 'waiting' THEN 3
         ELSE 4
       END,
       priority_level DESC,
       created_at ASC,
       token_number ASC`,
    [clinicId, tokenDate],
  );

  const activeToken =
    queueRows.find((item) => item.status === "in_service") ||
    queueRows.find((item) => item.status === "called") ||
    null;

  const waitingTokens = queueRows.filter(
    (item) => item.status === "waiting",
  );

  const targetWaitingIndex = waitingTokens.findIndex(
    (item) => item.id === target.id,
  );

  const isWaiting = target.status === "waiting";
  const isActive = ["called", "in_service"].includes(target.status);

  const patientsAhead = isWaiting ? targetWaitingIndex : 0;

  const averageTime = Math.max(
    1,
    Number(clinic.avg_time_per_patient) || 10,
  );

  const delayMinutes = Math.max(0, Number(clinic.delay_minutes) || 0);

  const estimatedWaitMinutes = isWaiting
    ? Math.max(
        0,
        (patientsAhead + (activeToken ? 1 : 0)) * averageTime +
          delayMinutes,
      )
    : 0;

  const completedTokens = queueRows
    .filter((item) => item.status === "completed")
    .slice(-4)
    .reverse()
    .map(safeToken);

  const upcomingTokens = isWaiting
  ? waitingTokens
      .slice(targetWaitingIndex + 1, targetWaitingIndex + 6)
      .map(safeToken)
  : waitingTokens.slice(0, 5).map(safeToken);

  return {
    date: tokenDate,
    patientToken: {
      tokenNumber: Number(target.token_number),
      status: target.status,
      patientsAhead,
      estimatedWaitMinutes,
    },
    currentToken: activeToken ? safeToken(activeToken) : null,
    pastTokens: completedTokens,
    upcomingTokens,
    queue: {
      isOpen: Boolean(clinic.is_open),
      isPaused: Boolean(clinic.queue_paused),
      waitingCount: waitingTokens.length,
      averageTime,
      delayMinutes,
    },
  };
}