
import "server-only";

import pool from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { hashPasswordSetupToken } from "@/lib/password-setup";

function validateSetupAccount(setup) {
  if (!["owner", "receptionist"].includes(setup.role)) {
    throw new Error("Account activation is not allowed.");
  }

  if (setup.is_active !== 0) {
    throw new Error("Account is already active.");
  }
}

export async function activateAccount(token, password) {
  // 1. Validate token format and calculate its hash.
  const tokenHash = hashPasswordSetupToken(token);

  // 2. Check token eligibility before expensive password hashing.
  const [initialRows] = await pool.execute(
    `SELECT
       pst.id AS token_id,
       pst.user_id,
       u.role,
       u.is_active
     FROM password_setup_tokens pst
     INNER JOIN users u ON u.id = pst.user_id
     WHERE pst.token_hash = ?
       AND pst.used_at IS NULL
       AND pst.expires_at > NOW()
     LIMIT 1`,
    [tokenHash],
  );

  if (initialRows.length === 0) {
    throw new Error("Invalid or expired setup link.");
  }

  validateSetupAccount(initialRows[0]);

  // 3. Hash password only after the initial token check.
  const passwordHash = await hashPassword(password);

  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    // 4. Lock and recheck token and account inside transaction.
    const [rows] = await connection.execute(
      `SELECT
         pst.id AS token_id,
         pst.user_id,
         u.role,
         u.is_active
       FROM password_setup_tokens pst
       INNER JOIN users u ON u.id = pst.user_id
       WHERE pst.token_hash = ?
         AND pst.used_at IS NULL
         AND pst.expires_at > NOW()
       LIMIT 1
       FOR UPDATE`,
      [tokenHash],
    );

    if (rows.length === 0) {
      throw new Error("Invalid or expired setup link.");
    }

    const setup = rows[0];

    validateSetupAccount(setup);

    // 5. Activate account and save password.
    const [userResult] = await connection.execute(
      `UPDATE users
       SET password_hash = ?,
           is_active = 1,
           failed_login_attempts = 0,
           locked_until = NULL
       WHERE id = ?
         AND is_active = 0`,
      [passwordHash, setup.user_id],
    );

    if (userResult.affectedRows !== 1) {
      throw new Error("Account activation is not allowed.");
    }

    // 6. Mark current token as used.
    const [tokenResult] = await connection.execute(
      `UPDATE password_setup_tokens
       SET used_at = NOW()
       WHERE id = ?
         AND used_at IS NULL
         AND expires_at > NOW()`,
      [setup.token_id],
    );

    if (tokenResult.affectedRows !== 1) {
      throw new Error("Invalid or expired setup link.");
    }

    // 7. Invalidate any other unused tokens for this user.
    await connection.execute(
      `UPDATE password_setup_tokens
       SET used_at = NOW()
       WHERE user_id = ?
         AND used_at IS NULL`,
      [setup.user_id],
    );

    await connection.commit();
    transactionStarted = false;

    return {
      success: true,
      message: "Account activated successfully.",
    };
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(
          "Account activation rollback failed:",
          rollbackError.message,
        );
      }
    }

    throw error;
  } finally {
    connection.release();
  }
}
