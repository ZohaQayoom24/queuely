import "server-only";

import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";

export async function archiveClinic({
  clinicId,
  actorUserId,
  ipAddress = null,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Lock clinic row and check its archive status.
    const [clinics] = await connection.execute(
      `
        SELECT id, archived_at
        FROM clinics
        WHERE id = ?
        LIMIT 1
        FOR UPDATE
      `,
      [clinicId],
    );

    if (clinics.length === 0) {
      await connection.rollback();

      return {
        success: false,
        message: "Clinic not found.",
        status: 404,
      };
    }

    if (clinics[0].archived_at !== null) {
      await connection.rollback();

      return {
        success: false,
        message: "Clinic is already archived.",
        status: 409,
      };
    }

    await connection.execute(
      `
        UPDATE clinics
        SET archived_at = NOW()
        WHERE id = ?
      `,
      [clinicId],
    );

    // Revoke all existing sessions of clinic users.
    await connection.execute(
      `
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE revoked_at IS NULL
          AND user_id IN (
            SELECT id
            FROM users
            WHERE clinic_id = ?
          )
      `,
      [clinicId],
    );

    // Record archive event in the same transaction.
    await createAuditLog({
      actorUserId,
      clinicId,
      action: "clinic_archived",
      entityType: "clinic",
      entityId: clinicId,
      details: {},
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      message: "Clinic archived successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
