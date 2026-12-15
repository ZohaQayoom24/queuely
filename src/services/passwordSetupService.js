import "server-only";

import pool from "@/lib/db";
import {
  generatePasswordSetupToken,
  hashPasswordSetupToken,
  PASSWORD_SETUP_TOKEN_DURATION_MINUTES,
} from "@/lib/password-setup";

export async function createPasswordSetupToken(userId) {
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new Error("Invalid user ID.");
  }

  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    // 1. Lock and verify the user account.
    const [users] = await connection.execute(
      `SELECT id, role, is_active
       FROM users
       WHERE id = ?
       LIMIT 1
       FOR UPDATE`,
      [userId],
    );

    if (users.length === 0) {
      throw new Error("User not found.");
    }

    const user = users[0];

    if (!["owner", "receptionist"].includes(user.role)) {
      throw new Error("Password setup is not allowed for this account.");
    }

    if (user.is_active !== 0) {
      throw new Error("Account is already active.");
    }

    // 2. Invalidate previous unused setup tokens.
    await connection.execute(
      `UPDATE password_setup_tokens
       SET used_at = NOW()
       WHERE user_id = ?
         AND used_at IS NULL`,
      [userId],
    );

    // 3. Generate a fresh secure token.
    const token = generatePasswordSetupToken();
    const tokenHash = hashPasswordSetupToken(token);

    // 4. Store only the token hash with its expiry.
    await connection.execute(
      `INSERT INTO password_setup_tokens (
        user_id,
        token_hash,
        expires_at
      )
      VALUES (
        ?,
        ?,
        DATE_ADD(NOW(), INTERVAL ? MINUTE)
      )`,
      [userId, tokenHash, PASSWORD_SETUP_TOKEN_DURATION_MINUTES],
    );

    await connection.commit();
    transactionStarted = false;

    // Original token is returned only for email delivery.
    return token;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(
          "Password setup token rollback failed:",
          rollbackError.message,
        );
      }
    }

    throw error;
  } finally {
    connection.release();
  }
}
