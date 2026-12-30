import { NextResponse } from "next/server";

import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { changePasswordSchema } from "@/validators/superAdminProfile";
import { hashPassword, verifyPassword } from "@/lib/password";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { createAuditLog } from "@/lib/audit-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(message, status) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function PATCH(request) {
  try {
    const user = await requireRole([ROLES.SUPER_ADMIN]);

    let clientIp = null;
    try {
      clientIp = getClientIp(request);
    } catch {
      clientIp = null;
    }

    if (clientIp) {
      const ipLimit = await checkRateLimit({
        identifier: `password-change-ip:${clientIp}`,
        limit: 30,
        windowSeconds: 900,
      });

      if (!ipLimit.allowed) {
        return errorResponse("Too many requests. Please try again later.", 429);
      }
    }

    const accountLimit = await checkRateLimit({
      identifier: `password-change-account:${user.id}`,
      limit: 10,
      windowSeconds: 900,
    });

    if (!accountLimit.allowed) {
      return errorResponse(
        "Too many password change requests. Please try again later.",
        429,
      );
    }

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

    const validPassword = await verifyPassword(rows[0].password_hash, currentPassword);

    if (!validPassword) {
      return errorResponse("Current password is incorrect.", 400);
    }

    const passwordHash = await hashPassword(newPassword);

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
      let revokeSql = `UPDATE user_sessions
       SET revoked_at = NOW()
       WHERE user_id = ?
         AND revoked_at IS NULL`;
      const revokeParams = [user.id];

      if (user.sessionId) {
        revokeSql += " AND id <> ?";
        revokeParams.push(user.sessionId);
      }

      await connection.execute(revokeSql, revokeParams);

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    await createAuditLog({
      actorUserId: user.id,
      clinicId: null,
      action: "super_admin_password_changed",
      entityType: "user",
      entityId: user.id,
      details: { sessionsRevoked: true },
      ipAddress: clientIp,
    });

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
