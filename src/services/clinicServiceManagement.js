import "server-only";

import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";

export async function getClinicServices(clinicId) {
  const [rows] = await pool.execute(
    `SELECT
       id,
       name,
       description,
       consultation_fee,
       duration_minutes,
       is_active,
       created_at,
       updated_at
     FROM services
     WHERE clinic_id = ?
     ORDER BY is_active DESC, name ASC`,
    [clinicId],
  );

  return rows;
}

export async function createClinicService({
  clinicId,
  actorUserId,
  name,
  description,
  consultationFee,
  durationMinutes,
  ipAddress,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [result] = await connection.execute(
      `INSERT INTO services (
        clinic_id,
        name,
        description,
        consultation_fee,
        duration_minutes
      )
      VALUES (?, ?, ?, ?, ?)`,
      [
        clinicId,
        name,
        description,
        consultationFee.toFixed(2),
        durationMinutes,
      ],
    );

    await createAuditLog({
      actorUserId,
      clinicId,
      action: "clinic_service_created",
      entityType: "service",
      entityId: result.insertId,
      details: {
        name,
        consultationFee,
        durationMinutes,
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      serviceId: result.insertId,
      message: "Service created successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateClinicService({
  clinicId,
  actorUserId,
  serviceId,
  name,
  description,
  consultationFee,
  durationMinutes,
  isActive,
  ipAddress,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [existingRows] = await connection.execute(
      `SELECT id, name, is_active
       FROM services
       WHERE id = ? AND clinic_id = ?
       LIMIT 1
       FOR UPDATE`,
      [serviceId, clinicId],
    );

    if (!existingRows.length) {
      await connection.rollback();
      return {
        success: false,
        status: 404,
        message: "Service not found.",
      };
    }

    const existing = existingRows[0];

    await connection.execute(
      `UPDATE services
       SET name = ?,
           description = ?,
           consultation_fee = ?,
           duration_minutes = ?,
           is_active = ?
       WHERE id = ? AND clinic_id = ?`,
      [
        name,
        description,
        consultationFee.toFixed(2),
        durationMinutes,
        isActive ? 1 : 0,
        serviceId,
        clinicId,
      ],
    );

    await createAuditLog({
      actorUserId,
      clinicId,
      action: "clinic_service_updated",
      entityType: "service",
      entityId: serviceId,
      details: {
        previousName: existing.name,
        name,
        isActive,
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      message: "Service updated successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteClinicService({
  clinicId,
  actorUserId,
  serviceId,
  ipAddress,
}) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [serviceRows] = await connection.execute(
      `SELECT id, name
       FROM services
       WHERE id = ? AND clinic_id = ?
       LIMIT 1
       FOR UPDATE`,
      [serviceId, clinicId],
    );

    if (!serviceRows.length) {
      await connection.rollback();
      return {
        success: false,
        status: 404,
        message: "Service not found.",
      };
    }

    const service = serviceRows[0];

    const [tokenRows] = await connection.execute(
      `SELECT COUNT(*) AS total
       FROM tokens
       WHERE service_id = ? AND clinic_id = ?`,
      [serviceId, clinicId],
    );

    const linkedTokens = Number(tokenRows[0].total);

    if (linkedTokens > 0) {
      await connection.rollback();
      return {
        success: false,
        status: 409,
        message:
          "This service is linked to existing tokens. Deactivate it instead of deleting it.",
      };
    }

    await connection.execute(
      `DELETE FROM services
       WHERE id = ? AND clinic_id = ?`,
      [serviceId, clinicId],
    );

    await createAuditLog({
      actorUserId,
      clinicId,
      action: "clinic_service_deleted",
      entityType: "service",
      entityId: serviceId,
      details: { name: service.name },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      message: "Service deleted successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

