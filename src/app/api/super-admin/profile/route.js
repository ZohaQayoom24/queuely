import { NextResponse } from "next/server";

import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import pool from "@/lib/db";

import { updateSuperAdminProfileSchema } from "@/validators/superAdminProfile";

import { updateSuperAdminProfile } from "@/services/superAdminProfileService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message, status) {
  return NextResponse.json({ success: false, message }, { status });
}

async function authenticate() {
  return requireRole([ROLES.SUPER_ADMIN]);
}

export async function GET() {
  try {
    const user = await authenticate();

    const [rows] = await pool.execute(
      `SELECT id, name, email, phone_number, role, created_at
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

    return NextResponse.json({
      success: true,
      profile: {
        id: rows[0].id,
        name: rows[0].name,
        email: rows[0].email,
        phoneNumber: rows[0].phone_number,
        role: rows[0].role,
        createdAt: rows[0].created_at,
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return jsonError(error.message, error.status);
    }

    console.error("Super Admin profile fetch failed:", error.message);
    return jsonError("Unable to load profile.", 500);
  }
}

export async function PATCH(request) {
  try {
    const user = await authenticate();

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

    const validation = updateSuperAdminProfileSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the submitted profile details.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 422 },
      );
    }

    await updateSuperAdminProfile({
      userId: user.id,
      name: validation.data.name,
      phoneNumber: validation.data.phoneNumber || null,
    });

    return NextResponse.json({
      success: true,
      message: "Profile updated successfully.",
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return jsonError(error.message, error.status);
    }

    if (error instanceof SyntaxError) {
      return jsonError("Invalid JSON request body.", 400);
    }

    console.error("Super Admin profile update failed:", error.message);
    return jsonError("Unable to update profile.", 500);
  }
}
