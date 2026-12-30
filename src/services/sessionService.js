import "server-only";

import pool from "@/lib/db";
import { generateSessionToken, hashSessionToken } from "@/lib/session";

const SESSION_DURATION_HOURS = 168;

export async function createSession(userId) {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);

  const expiresAt = new Date(
    Date.now() + SESSION_DURATION_HOURS * 60 * 60 * 1000,
  );

  await pool.execute(
    `INSERT INTO user_sessions (
      user_id,
      session_token_hash,
      expires_at,
      created_at,
      last_activity_at
    )
    VALUES (?, ?, ?, NOW(), NOW())`,
    [userId, tokenHash, expiresAt],
  );

  return {
    token,
    expiresAt,
  };
}

export async function revokeSession(token) {
  const tokenHash = hashSessionToken(token);

  await pool.execute(
    `UPDATE user_sessions
     SET revoked_at = NOW()
     WHERE session_token_hash = ?
       AND revoked_at IS NULL`,
    [tokenHash],
  );
}

export async function revokeAllUserSessions(userId) {
  await pool.execute(
    `UPDATE user_sessions
     SET revoked_at = NOW()
     WHERE user_id = ?
       AND revoked_at IS NULL`,
    [userId],
  );
}
