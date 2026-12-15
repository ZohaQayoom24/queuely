import "server-only";

import pool from "@/lib/db";

/**
 * Record a platform audit event.
 *
 * @param {object} params
 * @param {number|null} params.actorUserId
 * @param {number|null} params.clinicId
 * @param {string} params.action
 * @param {string} params.entityType
 * @param {number|null} params.entityId
 * @param {object|null} params.details
 * @param {string|null} params.ipAddress
 * @param {object|null} params.connection
 */
export async function createAuditLog({
  actorUserId = null,
  clinicId = null,
  action,
  entityType,
  entityId = null,
  details = null,
  ipAddress = null,
  connection = null,
}) {
  if (!action || !entityType) {
    throw new Error("Audit action and entity type are required.");
  }

  const db = connection || pool;

  const [result] = await db.execute(
    `
      INSERT INTO audit_logs (
        actor_user_id,
        clinic_id,
        action,
        entity_type,
        entity_id,
        details,
        ip_address
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [
      actorUserId,
      clinicId,
      action,
      entityType,
      entityId,
      details === null ? null : JSON.stringify(details),
      ipAddress,
    ],
  );

  return result.insertId;
}
