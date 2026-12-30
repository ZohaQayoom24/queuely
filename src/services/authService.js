import "server-only";

import pool from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { ROLES } from "@/constants/roles";

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 1440;

const INVALID_CREDENTIALS = {
  success: false,
  message: "Invalid email or password.",
};

export async function loginUser(email, password) {
  const connection = await pool.getConnection();

  let authenticatedUser = null;

  try {
    await connection.beginTransaction();

    const [users] = await connection.execute(
      `SELECT
        u.id,
        u.role,
        u.clinic_id,
        u.password_hash,
        u.is_active,
        u.failed_login_attempts,
        u.locked_until,
        (u.locked_until IS NOT NULL AND u.locked_until > NOW()) AS is_locked,
        c.is_active AS clinic_is_active,
        c.archived_at AS clinic_archived_at
       FROM users u
       LEFT JOIN clinics c ON c.id = u.clinic_id
       WHERE u.email = ?
       LIMIT 1
       FOR UPDATE`,
      [email],
    );

    if (users.length === 0) {
      await connection.rollback();
      return INVALID_CREDENTIALS;
    }

    const user = users[0];

    const allowedRoles = [
      ROLES.SUPER_ADMIN,
      ROLES.CLINIC_OWNER,
      ROLES.RECEPTIONIST,
    ];

    if (!allowedRoles.includes(user.role)) {
      await connection.rollback();
      return INVALID_CREDENTIALS;
    }

    const isSuperAdmin = user.role === ROLES.SUPER_ADMIN;
    const isReceptionist = user.role === ROLES.RECEPTIONIST;

    const clinicCanLogin =
      isSuperAdmin ||
      (user.clinic_id !== null &&
        Number(user.clinic_is_active) === 1 &&
        user.clinic_archived_at === null);

    if (
      Number(user.is_active) !== 1 ||
      Number(user.is_locked) === 1 ||
      !clinicCanLogin
    ) {
      await connection.rollback();
      return INVALID_CREDENTIALS;
    }

    // Receptionists authenticate with their shift code.
    // The API verifies it before creating a session.
    if (!isReceptionist) {
      const hasPassword =
        typeof password === "string" &&
        password.length > 0 &&
        Buffer.byteLength(password, "utf8") <= 1024;

      let isValid = false;

      if (hasPassword && user.password_hash) {
        isValid = await verifyPassword(user.password_hash, password);
      }

      if (!isValid) {
        const previousAttempts =
          user.locked_until !== null
            ? 0
            : Number(user.failed_login_attempts || 0);

        const attempts = previousAttempts + 1;

        await connection.execute(
          `UPDATE users
           SET failed_login_attempts = ?,
               locked_until = CASE
                 WHEN ? >= ${MAX_LOGIN_ATTEMPTS}
                 THEN DATE_ADD(NOW(), INTERVAL ${LOCK_DURATION_MINUTES} MINUTE)
                 ELSE NULL
               END
           WHERE id = ?`,
          [attempts, attempts, user.id],
        );

        await connection.commit();
        return INVALID_CREDENTIALS;
      }

      await connection.execute(
        `UPDATE users
         SET failed_login_attempts = 0,
             locked_until = NULL
         WHERE id = ?`,
        [user.id],
      );
    }

    authenticatedUser = {
      id: user.id,
      role: user.role,
    };

    await connection.commit();

    return {
      success: true,
      user: authenticatedUser,
    };
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Preserve the original error.
    }

    console.error("Login service error:", error.message);
    throw new Error("Login could not be completed.");
  } finally {
    connection.release();
  }
}
