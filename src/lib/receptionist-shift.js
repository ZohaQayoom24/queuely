import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import pool from "@/lib/db";

function hashCode(code) {
  const pepper = process.env.SHIFT_CODE_PEPPER;

  if (!pepper || pepper.length < 32) {
    throw new Error("SHIFT_CODE_PEPPER is not configured.");
  }

  return createHash("sha256").update(`${pepper}:${code}`).digest();
}

export async function verifyReceptionistShiftCode(userId, code) {
  if (
    typeof code !== "string" ||
    !/^\d{6}$/.test(code) ||
    !Number.isSafeInteger(Number(userId)) ||
    Number(userId) <= 0
  ) {
    return false;
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT
         sc.id,
         sc.code_hash,
         sc.failed_attempts,
         (sc.locked_until IS NOT NULL AND sc.locked_until > NOW()) AS is_locked
       FROM receptionist_shift_codes sc
       INNER JOIN users u
         ON u.id = sc.user_id
        AND u.clinic_id = sc.clinic_id
       INNER JOIN clinics c
         ON c.id = sc.clinic_id
       WHERE sc.user_id = ?
         AND sc.deactivated_at IS NULL
         AND u.role = 'receptionist'
         AND u.is_active = 1
         AND c.is_active = 1
         AND c.archived_at IS NULL
       ORDER BY sc.id DESC
       LIMIT 1
       FOR UPDATE`,
      [Number(userId)],
    );

    if (!rows.length) {
      await connection.commit();
      return false;
    }

    const record = rows[0];

    if (Number(record.is_locked) === 1) {
      await connection.commit();
      return false;
    }

    const suppliedHash = hashCode(code);
    const storedHash = Buffer.from(record.code_hash, "hex");

    const isValid =
      storedHash.length === suppliedHash.length &&
      timingSafeEqual(storedHash, suppliedHash);

    if (!isValid) {
      const attempts = Number(record.failed_attempts || 0) + 1;

      await connection.execute(
        `UPDATE receptionist_shift_codes
         SET failed_attempts = ?,
             locked_until = CASE
               WHEN ? >= 5
               THEN DATE_ADD(NOW(), INTERVAL 15 MINUTE)
               ELSE NULL
             END
         WHERE id = ?`,
        [attempts, attempts, record.id],
      );

      await connection.commit();
      return false;
    }

    await connection.execute(
      `UPDATE receptionist_shift_codes
       SET failed_attempts = 0,
           locked_until = NULL
       WHERE id = ?`,
      [record.id],
    );

    await connection.commit();

    return true;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Preserve the original error.
    }

    console.error("Shift code verification failed:", error.message);
    throw new Error("Shift code verification could not be completed.");
  } finally {
    connection.release();
  }
}
