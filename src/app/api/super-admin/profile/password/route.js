import { NextResponse } from "next/server";
import argon2 from "argon2";

import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { changePasswordSchema } from "@/validators/superAdminProfile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(message, status) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function PATCH(request) {
  try {
    const user = await requireRole([ROLES.SUPER_ADMIN]);

    const origin = request.headers.get("origin");
    const host = request.headers.get("host");

    if (!origin || !host || new URL(origin).host !== host) {
      return errorResponse("Invalid request origin.", 403);
    }

    if (!request.headers.get("content-type")?.includes("application/json")) {
      return errorResponse("JSON content type is required.", 415);
    }

    const length = Number(request.headers.get("content-length") || 0);

    if (length > 4096) {
      return errorResponse("Request body is too large.", 413);
    }

    const body = await request.json();
    const validation = changePasswordSchema.safeParse(body);

    if (!validation.success) {
      return errorResponse("Please check your password details.", 422);
    }

    const { currentPassword, newPassword } = validation.data;

    if (currentPassword === newPassword) {
      return errorResponse(
        "Your new password must be different from your current password.",
        400,
      );
    }

    const [rows] = await pool.execute(
      `SELECT password_hash
       FROM users
       WHERE id = ?
         AND role = 'super_admin'
         AND is_active = 1
       LIMIT 1`,
      [user.id],
    );

    if (!rows.length) {
      return errorResponse("Account not found.", 404);
    }

    const validPassword = await argon2.verify(
      rows[0].password_hash,
      currentPassword,
    );

    if (!validPassword) {
      return errorResponse("Current password is incorrect.", 400);
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      await connection.execute(
        `UPDATE users
         SET password_hash = ?
         WHERE id = ?
           AND role = 'super_admin'
           AND is_active = 1`,
        [passwordHash, user.id],
      );

      // Revoke other sessions. Keep the current session active.
      await connection.execute(
        `UPDATE user_sessions
         SET revoked_at = NOW()
         WHERE user_id = ?
           AND id <> ?
           AND revoked_at IS NULL`,
        [user.id, user.sessionId],
      );

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    return NextResponse.json({
      success: true,
      message: "Password changed successfully.",
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return errorResponse(error.message, error.status);
    }

    if (error instanceof SyntaxError) {
      return errorResponse("Invalid JSON request body.", 400);
    }

    console.error("Password update failed:", error.message);
    return errorResponse("Unable to change password.", 500);
  }
}
