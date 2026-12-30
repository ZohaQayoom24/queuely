import { NextResponse } from "next/server";

import { requireRole, AuthorizationError } from "@/lib/authorization";

import { ROLES } from "@/constants/roles";
import pool from "@/lib/db";

import { requestEmailChangeSchema } from "@/validators/superAdminProfile";

import { requestSuperAdminEmailChange } from "@/services/superAdminProfileService";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { env } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message, status) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function POST(request) {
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
        identifier: `email-change-ip:${clientIp}`,
        limit: 20,
        windowSeconds: 900,
      });

      if (!ipLimit.allowed) {
        return jsonError("Too many requests. Please try again later.", 429);
      }
    }

    const accountLimit = await checkRateLimit({
      identifier: `email-change-account:${user.id}`,
      limit: 10,
      windowSeconds: 900,
    });

    if (!accountLimit.allowed) {
      return jsonError("Too many requests. Please try again later.", 429);
    }

    // Same-origin protection
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");

    if (!origin || !host) {
      return jsonError("Invalid request origin.", 403);
    }

    let originHost;

    try {
      originHost = new URL(origin).host;
    } catch {
      return jsonError("Invalid request origin.", 403);
    }

    if (originHost !== host) {
      return jsonError("Cross-origin requests are not allowed.", 403);
    }

    if (!request.headers.get("content-type")?.includes("application/json")) {
      return jsonError("JSON content type is required.", 415);
    }

    const contentLength = Number(request.headers.get("content-length") || 0);

    if (contentLength > 4096) {
      return jsonError("Request body is too large.", 413);
    }

    const body = await request.json();

    const validation = requestEmailChangeSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid email address.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 422 },
      );
    }

    const [rows] = await pool.execute(
      `SELECT email
       FROM users
       WHERE id = ?
         AND role = 'super_admin'
         AND is_active = 1
       LIMIT 1`,
      [user.id],
    );

    if (!rows.length) {
      return jsonError("Profile not found.", 404);
    }

    await requestSuperAdminEmailChange({
      userId: user.id,
      currentEmail: rows[0].email,
      newEmail: validation.data.newEmail,
      verificationUrl: `${env.QUEUELY_APP_URL.replace(/\/$/, "")}/super-admin/profile/verify-email`,
    });

    return NextResponse.json({
      success: true,
      message: "Verification email sent. Please check your new email address.",
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return jsonError(error.message, error.status);
    }

    if (error instanceof SyntaxError) {
      return jsonError("Invalid JSON request body.", 400);
    }

    if (
      error.message === "This is already your current email address." ||
      error.message === "This email address is already in use."
    ) {
      return jsonError(error.message, 409);
    }

    console.error("Email verification request failed:", error.message);

    return jsonError("Unable to send verification email.", 500);
  }
}
