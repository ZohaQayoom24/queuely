import "server-only";

import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";

export async function updateClinicStatus({
  clinicId,
  isActive,
  actorUserId,
  ipAddress = null,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Lock clinic row and check its current status.
    const [clinics] = await connection.execute(
      `
        SELECT id, is_active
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

    const previousStatus = Number(clinics[0].is_active);
    const newStatus = isActive ? 1 : 0;

    // Update only when the status actually changes.
    if (previousStatus !== newStatus) {
      await connection.execute(
        `
          UPDATE clinics
          SET
            activated_at = CASE
              WHEN is_active = 0 AND ? = 1 THEN NOW()
              ELSE activated_at
            END,
            is_active = ?
          WHERE id = ?
        `,
        [newStatus, newStatus, clinicId],
      );

      await createAuditLog({
        actorUserId,
        clinicId,
        action: isActive ? "clinic_activated" : "clinic_deactivated",
        entityType: "clinic",
        entityId: clinicId,
        details: {
          previousStatus: previousStatus === 1 ? "active" : "inactive",
          newStatus: newStatus === 1 ? "active" : "inactive",
        },
        ipAddress,
        connection,
      });
    }

    // Revoke existing clinic sessions when deactivated.
    if (!isActive) {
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
    }

    await connection.commit();

    return {
      success: true,
      message: isActive
        ? "Clinic activated successfully."
        : "Clinic deactivated successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
