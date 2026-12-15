import "server-only";

import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";

export class QueueError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "QueueError";
    this.status = status;
  }
}

const ACTIVE_STATUSES = ["called", "in_service"];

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

async function getClinicSettings(connection, clinicId, lock = false) {
  const [rows] = await connection.execute(
    `SELECT clinic_id, timezone, is_open, queue_paused, delay_minutes
     FROM clinic_settings
     WHERE clinic_id = ?
     LIMIT 1
     ${lock ? "FOR UPDATE" : ""}`,
    [clinicId],
  );

  if (!rows.length) {
    throw new QueueError("Clinic settings were not found.", 404);
  }

  return rows[0];
}

async function recordQueueEvent(
  connection,
  {
    clinicId,
    userId,
    tokenId = null,
    eventType,
    oldStatus = null,
    newStatus = null,
    details = null,
  },
) {
  await connection.execute(
    `INSERT INTO queue_events
      (clinic_id, token_id, user_id, event_type, old_status, new_status, event_details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      clinicId,
      tokenId,
      userId,
      eventType,
      oldStatus,
      newStatus,
      details === null ? null : JSON.stringify(details),
    ],
  );
}

async function recordAudit(
  connection,
  { clinicId, userId, action, tokenId = null, details = null },
) {
  await createAuditLog({
    actorUserId: userId,
    clinicId,
    action,
    entityType: "token",
    entityId: tokenId,
    details,
    connection,
  });
}

/**
 * All queue-changing operations lock the clinic_settings row first.
 * This serializes Owner and Receptionist actions for the same clinic.
 */
async function withQueueLock({ clinicId, userId }, callback) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const settings = await getClinicSettings(connection, clinicId, true);

    const result = await callback(connection, settings);

    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function getTokenForUpdate(connection, clinicId, tokenId) {
  const [rows] = await connection.execute(
    `SELECT id, token_number, patient_name, patient_phone,
        booking_source, status, payment_status, priority_level, token_date,
        called_at, started_at, created_at
 FROM tokens
 WHERE id = ?
   AND clinic_id = ?
   AND payment_status = 'paid'
   AND deleted_at IS NULL
 LIMIT 1
 FOR UPDATE`,
    [tokenId, clinicId],
  );

 if (!rows.length) {
   throw new QueueError("Token was not found.", 404);
 }

 const token = rows[0];

 if (token.booking_source === "online" && token.payment_status !== "paid") {
   throw new QueueError(
     "Online appointment must be confirmed and paid before queue operations.",
     409,
   );
 }

 return token;
}

async function ensureQueueCanOperate(settings) {
  if (!settings.is_open) {
    throw new QueueError("The clinic is currently closed.", 409);
  }

  if (settings.queue_paused) {
    throw new QueueError(
      "The queue is paused. Resume it before continuing.",
      409,
    );
  }
}

async function ensureNoActiveToken(connection, clinicId, tokenDate) {
  const [rows] = await connection.execute(
    `SELECT id, token_number, patient_name, status
     FROM tokens
     WHERE clinic_id = ?
       AND token_date = ?
       AND deleted_at IS NULL
       AND status IN ('called', 'in_service')
     ORDER BY called_at DESC, id DESC
     LIMIT 1
     FOR UPDATE`,
    [clinicId, tokenDate],
  );

  if (rows.length) {
    throw new QueueError(
      `Token #${rows[0].token_number} is already ${rows[0].status.replace("_", " ")}. Complete or skip it first.`,
      409,
    );
  }
}

export async function getLiveQueue({ clinicId }) {
  const connection = await pool.getConnection();

  try {
    const settings = await getClinicSettings(connection, clinicId);
    const tokenDate = getClinicDate(settings.timezone);

    const [tokens] = await connection.execute(
      `SELECT
         id,
         token_number,
         patient_name,
         patient_phone,
         patient_email,
         booking_source,
         status,
         priority_level,
         token_date,
         called_at,
         started_at,
         created_at,
         service_name_snapshot,
         consultation_time,
         consultation_fee
       FROM tokens
       WHERE clinic_id = ?
         AND token_date = ?
         AND deleted_at IS NULL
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

    const waitingCount = tokens.filter(
      (token) => token.status === "waiting",
    ).length;
    const completedCount = tokens.filter(
      (token) => token.status === "completed",
    ).length;
    const noShowCount = tokens.filter(
      (token) => token.status === "no_show",
    ).length;

    return {
      date: tokenDate,
      settings: {
        isOpen: Boolean(settings.is_open),
        isPaused: Boolean(settings.queue_paused),
        delayMinutes: settings.delay_minutes,
        timeZone: settings.timezone,
      },
      summary: {
        total: tokens.length,
        waiting: waitingCount,
        completed: completedCount,
        noShow: noShowCount,
      },
      tokens,
    };
  } finally {
    connection.release();
  }
}

export async function callNextPatient({ clinicId, userId }) {
  return withQueueLock({ clinicId, userId }, async (connection, settings) => {
    await ensureQueueCanOperate(settings);

    const tokenDate = getClinicDate(settings.timezone);

    await ensureNoActiveToken(connection, clinicId, tokenDate);

   
const [rows] = await connection.execute(
  `SELECT
     id,
     token_number,
     patient_name,
     status
   FROM tokens
   WHERE clinic_id = ?
     AND token_date = ?
     AND status = 'waiting'
     AND payment_status = 'paid'
     AND deleted_at IS NULL
   ORDER BY priority_level DESC, created_at ASC, token_number ASC
   LIMIT 1
   FOR UPDATE`,
  [clinicId, tokenDate],
);


    if (!rows.length) {
      throw new QueueError("There are no waiting patients in the queue.", 404);
    }

    const token = rows[0];

    const [updated] = await connection.execute(
      `UPDATE tokens
       SET status = 'called', called_at = NOW()
       WHERE id = ?
         AND clinic_id = ?
         AND status = 'waiting'`,
      [token.id, clinicId],
    );

    if (updated.affectedRows !== 1) {
      throw new QueueError(
        "This token has already been updated. Refresh the queue.",
        409,
      );
    }

    await recordQueueEvent(connection, {
      clinicId,
      userId,
      tokenId: token.id,
      eventType: "token_called",
      oldStatus: "waiting",
      newStatus: "called",
    });

    await recordAudit(connection, {
      clinicId,
      userId,
      action: "queue.token_called",
      tokenId: token.id,
      details: { tokenNumber: token.token_number },
    });

    return {
      id: token.id,
      tokenNumber: token.token_number,
      patientName: token.patient_name,
    };
  });
}

export async function recallToken({ clinicId, userId, tokenId }) {
  return withQueueLock({ clinicId, userId }, async (connection, settings) => {
    await ensureQueueCanOperate(settings);

    const token = await getTokenForUpdate(connection, clinicId, tokenId);

    if (token.status !== "called") {
      throw new QueueError("Only a called token can be recalled.", 409);
    }

    await recordQueueEvent(connection, {
      clinicId,
      userId,
      tokenId,
      eventType: "token_recalled",
      oldStatus: "called",
      newStatus: "called",
    });

    await recordAudit(connection, {
      clinicId,
      userId,
      action: "queue.token_recalled",
      tokenId,
      details: { tokenNumber: token.token_number },
    });

    return {
      id: token.id,
      tokenNumber: token.token_number,
      patientName: token.patient_name,
    };
  });
}

export async function startConsultation({ clinicId, userId, tokenId }) {
  return withQueueLock({ clinicId, userId }, async (connection, settings) => {
    await ensureQueueCanOperate(settings);

    const token = await getTokenForUpdate(connection, clinicId, tokenId);

    if (token.status !== "called") {
      throw new QueueError("Only a called token can start consultation.", 409);
    }

    const [updated] = await connection.execute(
      `UPDATE tokens
       SET status = 'in_service', started_at = NOW()
       WHERE id = ? AND clinic_id = ? AND status = 'called'`,
      [tokenId, clinicId],
    );

    if (updated.affectedRows !== 1) {
      throw new QueueError("This token has already been updated.", 409);
    }

    await recordQueueEvent(connection, {
      clinicId,
      userId,
      tokenId,
      eventType: "token_started",
      oldStatus: "called",
      newStatus: "in_service",
    });

    await recordAudit(connection, {
      clinicId,
      userId,
      action: "queue.consultation_started",
      tokenId,
      details: { tokenNumber: token.token_number },
    });

    return { id: token.id, tokenNumber: token.token_number };
  });
}

export async function completeToken({ clinicId, userId, tokenId }) {
  return withQueueLock({ clinicId, userId }, async (connection) => {
    const token = await getTokenForUpdate(connection, clinicId, tokenId);

    if (token.status !== "in_service") {
      throw new QueueError("Only an in-service token can be completed.", 409);
    }

    const [updated] = await connection.execute(
      `UPDATE tokens
       SET status = 'completed', completed_at = NOW()
       WHERE id = ? AND clinic_id = ? AND status = 'in_service'`,
      [tokenId, clinicId],
    );

    if (updated.affectedRows !== 1) {
      throw new QueueError("This token has already been updated.", 409);
    }

    await recordQueueEvent(connection, {
      clinicId,
      userId,
      tokenId,
      eventType: "token_completed",
      oldStatus: "in_service",
      newStatus: "completed",
    });

    await recordAudit(connection, {
      clinicId,
      userId,
      action: "queue.token_completed",
      tokenId,
      details: { tokenNumber: token.token_number },
    });

    return { id: token.id, tokenNumber: token.token_number };
  });
}

export async function markTokenNoShow({ clinicId, userId, tokenId }) {
  return withQueueLock({ clinicId, userId }, async (connection) => {
    const token = await getTokenForUpdate(connection, clinicId, tokenId);

    // No Show is only valid after the receptionist has called the patient.
    // An in-service consultation must never be marked as a missed call.
    if (token.status !== "called") {
      throw new QueueError(
        "Only a called patient can be marked as No Show.",
        409,
      );
    }

    const [updated] = await connection.execute(
      `UPDATE tokens
       SET status = 'no_show', no_show_at = NOW()
       WHERE id = ? AND clinic_id = ? AND status = 'called'`,
      [tokenId, clinicId],
    );

    if (updated.affectedRows !== 1) {
      throw new QueueError("This token has already been updated.", 409);
    }

    if (token.booking_source === "online") {
      await connection.execute(
        `UPDATE daily_sequences
         SET online_tokens_issued = GREATEST(online_tokens_issued - 1, 0)
         WHERE clinic_id = ? AND token_date = ?`,
        [clinicId, token.token_date],
      );
    }

    await recordQueueEvent(connection, {
      clinicId,
      userId,
      tokenId,
      eventType: "token_no_show",
      oldStatus: "called",
      newStatus: "no_show",
    });

    await recordAudit(connection, {
      clinicId,
      userId,
      action: "queue.token_no_show",
      tokenId,
      details: { tokenNumber: token.token_number },
    });

    return { id: token.id, tokenNumber: token.token_number };
  });
}

export async function updateTokenPriority({
  clinicId,
  userId,
  tokenId,
  priorityLevel,
}) {
  if (![0, 1, 2].includes(priorityLevel)) {
    throw new QueueError("Invalid priority level.", 422);
  }

  return withQueueLock({ clinicId, userId }, async (connection) => {
    const token = await getTokenForUpdate(connection, clinicId, tokenId);

    if (!["waiting", "called"].includes(token.status)) {
      throw new QueueError(
        "Priority can only be changed for waiting or called tokens.",
        409,
      );
    }

    await connection.execute(
      `UPDATE tokens
       SET priority_level = ?
       WHERE id = ? AND clinic_id = ?`,
      [priorityLevel, tokenId, clinicId],
    );

    await recordQueueEvent(connection, {
      clinicId,
      userId,
      tokenId,
      eventType: "priority_changed",
      oldStatus: token.status,
      newStatus: token.status,
      details: {
        oldPriority: token.priority_level,
        newPriority: priorityLevel,
      },
    });

    await recordAudit(connection, {
      clinicId,
      userId,
      action: "queue.priority_changed",
      tokenId,
      details: {
        oldPriority: token.priority_level,
        newPriority: priorityLevel,
      },
    });

    return { id: token.id, priorityLevel };
  });
}

export async function setQueuePaused({ clinicId, userId, paused }) {
  if (typeof paused !== "boolean") {
    throw new QueueError("A valid pause value is required.", 422);
  }

  return withQueueLock({ clinicId, userId }, async (connection, settings) => {
    const currentValue = Boolean(settings.queue_paused);

    if (currentValue === paused) {
      return { isPaused: currentValue };
    }

    await connection.execute(
      `UPDATE clinic_settings
       SET queue_paused = ?
       WHERE clinic_id = ?`,
      [paused ? 1 : 0, clinicId],
    );

    await recordQueueEvent(connection, {
      clinicId,
      userId,
      eventType: paused ? "queue_paused" : "queue_resumed",
      details: { changedBy: userId },
    });

    await createAuditLog({
      actorUserId: userId,
      clinicId,
      action: paused ? "queue.paused" : "queue.resumed",
      entityType: "clinic_queue",
      details: { isPaused: paused },
      connection,
    });

    return { isPaused: paused };
  });
}
