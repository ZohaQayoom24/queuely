
import "server-only";

import pool from "@/lib/db";

function safeToken(token) {
  return {
    tokenNumber: Number(token.token_number),
    status: token.status,
  };
}

function compareAppointmentTime(a, b) {
  const timeA = a.consultation_time || "23:59:59";
  const timeB = b.consultation_time || "23:59:59";

  if (timeA !== timeB) {
    return timeA.localeCompare(timeB);
  }

  const createdA = new Date(a.created_at).getTime();
  const createdB = new Date(b.created_at).getTime();

  if (createdA !== createdB) {
    return createdA - createdB;
  }

  return Number(a.token_number) - Number(b.token_number);
}

export async function getPublicTokenTracking({
  clinicSlug,
  trackingCode,
}) {
  if (
    typeof clinicSlug !== "string" ||
    !/^[a-zA-Z0-9-]{1,100}$/.test(clinicSlug) ||
    typeof trackingCode !== "string" ||
    !/^[a-f0-9]{64}$/i.test(trackingCode)
  ) {
    return null;
  }

  const [clinicRows] = await pool.execute(
    `SELECT
       c.id,
       s.avg_time_per_patient,
       s.delay_minutes,
       s.timezone,
       s.is_open,
       s.queue_paused
     FROM clinics c
     INNER JOIN clinic_settings s
       ON s.clinic_id = c.id
     WHERE c.slug = ?
       AND c.is_active = 1
       AND c.archived_at IS NULL
     LIMIT 1`,
    [clinicSlug],
  );

  if (!clinicRows.length) return null;

  const clinic = clinicRows[0];

  const [targetRows] = await pool.execute(
    `SELECT
       id,
       token_number,
       DATE_FORMAT(token_date, '%Y-%m-%d') AS token_date,
       DATE_FORMAT(token_date, '%Y-%m-%d') AS consultation_date,
       TIME_FORMAT(consultation_time, '%H:%i') AS consultation_time,
       status,
       payment_status,
       priority_level,
       created_at,
       booking_source
     FROM tokens
     WHERE clinic_id = ?
       AND public_token_id = ?
       AND deleted_at IS NULL
       AND (
         payment_status = 'paid'
         OR (
           booking_source = 'online'
           AND payment_status = 'pending'
           AND status IN ('pending_confirmation', 'cancelled')
         )
       )
     LIMIT 1`,
    [clinic.id, trackingCode.toLowerCase()],
  );

  if (!targetRows.length) return null;

  const target = targetRows[0];
  const tokenDate = target.token_date;

  // Checked-in and previously processed queue tokens.
  const [queueRows] = await pool.execute(
    `SELECT
       id,
       token_number,
       status,
       priority_level,
       consultation_time,
       created_at,
       called_at,
       started_at,
       completed_at
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?
       AND payment_status = 'paid'
       AND deleted_at IS NULL
       AND status IN (
         'waiting',
         'called',
         'in_service',
         'completed',
         'skipped',
         'no_show',
         'cancelled'
       )`,
    [clinic.id, tokenDate],
  );

  // Online appointments reserved but not yet checked in.
  const [reservedRows] = await pool.execute(
    `SELECT
       id,
       token_number,
       status,
       consultation_time,
       created_at
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?
       AND booking_source = 'online'
       AND payment_status = 'pending'
       AND status = 'pending_confirmation'
       AND deleted_at IS NULL`,
    [clinic.id, tokenDate],
  );

  const activeToken =
    queueRows.find((item) => item.status === "in_service") ||
    queueRows.find((item) => item.status === "called") ||
    null;

  const waitingTokens = queueRows
    .filter((item) => item.status === "waiting")
    .sort(compareAppointmentTime);

  const reservedTokens = reservedRows.sort(compareAppointmentTime);

  // Scheduled entries are visible, but reservations are not counted
  // as physically waiting until reception checks them in.
  const scheduledTokens = [
    ...waitingTokens,
    ...reservedTokens,
  ].sort(compareAppointmentTime);

  const targetIsWaiting = target.status === "waiting";
  const targetIsPending =
    target.status === "pending_confirmation";

  const targetWaitingIndex = waitingTokens.findIndex(
    (item) => Number(item.id) === Number(target.id),
  );

  const patientsAhead =
    targetIsWaiting && targetWaitingIndex >= 0
      ? targetWaitingIndex
      : null;

  const averageTime = Math.max(
    1,
    Number(clinic.avg_time_per_patient) || 10,
  );

  const delayMinutes = Math.max(
    0,
    Number(clinic.delay_minutes) || 0,
  );

  const estimatedWaitMinutes =
    targetIsWaiting && patientsAhead !== null
      ? Math.max(
          0,
          (patientsAhead + (activeToken ? 1 : 0)) *
            averageTime +
            delayMinutes,
        )
      : null;

  const targetScheduleIndex = scheduledTokens.findIndex(
    (item) => Number(item.id) === Number(target.id),
  );

  const upcomingTokens = (
    targetScheduleIndex >= 0
      ? scheduledTokens.slice(targetScheduleIndex + 1)
      : scheduledTokens
  )
    .slice(0, 5)
    .map(safeToken);

  const completedTokens = queueRows
    .filter((item) => item.status === "completed")
    .sort((a, b) => {
      const dateA = new Date(a.completed_at || a.created_at).getTime();
      const dateB = new Date(b.completed_at || b.created_at).getTime();
      return dateB - dateA;
    })
    .slice(0, 4)
    .map(safeToken);

  return {
    date: tokenDate,

    patientToken: {
      tokenNumber: Number(target.token_number),
      consultationDate: target.consultation_date,
      consultationTime: target.consultation_time,
      status: target.status,
      paymentStatus: target.payment_status,
      bookingSource: target.booking_source,
      patientsAhead,
      estimatedWaitMinutes,
      awaitingReception: targetIsPending,
    },

    currentToken: activeToken
      ? safeToken(activeToken)
      : null,

    pastTokens: completedTokens,
    upcomingTokens,

    queue: {
      isOpen: Boolean(clinic.is_open),
      isPaused: Boolean(clinic.queue_paused),
      waitingCount: waitingTokens.length,
      reservedCount: reservedTokens.length,
      averageTime,
      delayMinutes,
    },
  };
}