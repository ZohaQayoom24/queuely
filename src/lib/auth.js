import "server-only";

import { z } from "zod";
import { cookies } from "next/headers";

import pool from "@/lib/db";
import { SESSION_COOKIE_NAME } from "@/lib/session-cookie";
import { hashSessionToken } from "@/lib/session";

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(254)
      .transform((value) => value.toLowerCase()),

    password: z.string().max(1024).optional(),

    shiftCode: z
      .string()
      .regex(/^\d{6}$/, "Enter a valid 6-digit shift code.")
      .optional(),
  })
  .strict();

const IDLE_TIMEOUT_MINUTES = 60;
const ACTIVITY_UPDATE_MINUTES = 5;

export async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    if (!token) return null;

    const tokenHash = hashSessionToken(token);

    const [rows] = await pool.execute(
      `SELECT
        s.id AS session_id,
        s.user_id,
        s.last_activity_at,
        s.expires_at,
        u.name,
        u.email,
        u.role,
        u.clinic_id
       FROM user_sessions s
       INNER JOIN users u ON u.id = s.user_id
       LEFT JOIN clinics c ON c.id = u.clinic_id
       WHERE s.session_token_hash = ?
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
         AND s.last_activity_at > DATE_SUB(
           NOW(),
           INTERVAL ${IDLE_TIMEOUT_MINUTES} MINUTE
         )
         AND u.is_active = 1
         AND (
           u.role = 'super_admin'
           OR (
             c.is_active = 1
             AND c.archived_at IS NULL
           )
         )
       LIMIT 1`,
      [tokenHash],
    );

    if (rows.length === 0) return null;

    const user = rows[0];

    await pool.execute(
      `UPDATE user_sessions
       SET last_activity_at = NOW()
       WHERE id = ?
         AND revoked_at IS NULL
         AND expires_at > NOW()
         AND last_activity_at > DATE_SUB(
           NOW(),
           INTERVAL ${IDLE_TIMEOUT_MINUTES} MINUTE
         )
         AND last_activity_at < DATE_SUB(
           NOW(),
           INTERVAL ${ACTIVITY_UPDATE_MINUTES} MINUTE
         )`,
      [user.session_id],
    );

    return {
      id: user.user_id,
      name: user.name,
      email: user.email,
      role: user.role,
      clinicId: user.clinic_id,
      sessionId: user.session_id,
    };
  } catch (error) {
    console.error("Session verification failed:", error.message);
    return null;
  }
}
