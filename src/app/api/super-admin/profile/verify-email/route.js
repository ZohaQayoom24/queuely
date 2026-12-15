import { NextResponse } from "next/server";
import crypto from "node:crypto";

import { requireRole, AuthorizationError } from "@/lib/authorization";

import { ROLES } from "@/constants/roles";
import pool from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message, status) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function POST(request) {
  let connection;

  try {
    const user = await requireRole([ROLES.SUPER_ADMIN]);

    const origin = request.headers.get("origin");
    const host = request.headers.get("host");

    if (!origin || !host || new URL(origin).host !== host) {
      return jsonError("Invalid request origin.", 403);
    }

    if (!request.headers.get("content-type")?.includes("application/json")) {
      return jsonError("JSON content type is required.", 415);
    }

    const length = Number(request.headers.get("content-length") || 0);

    if (length > 4096) {
      return jsonError("Request body is too large.", 413);
    }

    const body = await request.json();

    if (
      !body ||
      typeof body.token !== "string" ||
      !/^[a-f0-9]{64}$/i.test(body.token)
    ) {
      return jsonError("Invalid verification token.", 400);
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(body.token)
      .digest("hex");

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [verificationRows] = await connection.execute(
      `SELECT id, new_email
       FROM user_email_verifications
       WHERE user_id = ?
         AND token_hash = ?
         AND verified_at IS NULL
         AND expires_at > NOW()
       LIMIT 1
       FOR UPDATE`,
      [user.id, tokenHash],
    );

    if (!verificationRows.length) {
      await connection.rollback();
      return jsonError("Verification link is invalid or expired.", 400);
    }

    const verification = verificationRows[0];

    const [existingRows] = await connection.execute(
      `SELECT id
       FROM users
       WHERE email = ?
         AND id <> ?
       LIMIT 1
       FOR UPDATE`,
      [verification.new_email, user.id],
    );

    if (existingRows.length) {
      await connection.rollback();
      return jsonError("This email address is already in use.", 409);
    }

    const [updateResult] = await connection.execute(
      `UPDATE users
       SET email = ?
       WHERE id = ?
         AND role = 'super_admin'
         AND is_active = 1`,
      [verification.new_email, user.id],
    );

    if (updateResult.affectedRows !== 1) {
      await connection.rollback();
      return jsonError("Email address could not be updated.", 400);
    }

    await connection.execute(
      `UPDATE user_email_verifications
       SET verified_at = NOW()
       WHERE id = ?`,
      [verification.id],
    );

    await connection.execute(
      `DELETE FROM user_email_verifications
       WHERE user_id = ?
         AND id <> ?`,
      [user.id, verification.id],
    );

    await connection.commit();

    return NextResponse.json({
      success: true,
      message: "Email address verified and updated successfully.",
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    if (error instanceof AuthorizationError) {
      return jsonError(error.message, error.status);
    }

    if (error instanceof SyntaxError) {
      return jsonError("Invalid JSON request body.", 400);
    }

    console.error("Email verification failed:", error.message);
    return jsonError("Unable to verify email address.", 500);
  } finally {
    connection?.release();
  }
}
