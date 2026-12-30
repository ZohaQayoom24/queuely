import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";

import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { createAuditLog } from "@/lib/audit-log";
import { hashPassword } from "@/lib/password";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";

const errorResponse = (message, status = 400) =>
  NextResponse.json({ success: false, message }, { status });

function isValidEmail(email) {
  return (
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

export async function GET() {
  try {
    const owner = await requireRole([ROLES.CLINIC_OWNER]);

    const [users] = await pool.execute(
      `SELECT id, name, email, is_active, created_at
       FROM users
       WHERE clinic_id = ?
         AND role = 'receptionist'
       ORDER BY id ASC`,
      [owner.clinicId],
    );

    if (users.length > 1) {
      return errorResponse(
        "Multiple Receptionist accounts exist. Please resolve them before continuing.",
        409,
      );
    }

    return NextResponse.json(
      {
        success: true,
        data:
          users.length === 1
            ? {
                id: users[0].id,
                name: users[0].name,
                email: users[0].email,
                isActive: Boolean(users[0].is_active),
                createdAt: users[0].created_at,
              }
            : null,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return errorResponse(error.message, error.status);
    }

    console.error("Receptionist account fetch failed:", error.message);
    return errorResponse("Unable to load Receptionist account.", 500);
  }
}

export async function PUT(request) {
  let connection;

  try {
    const owner = await requireRole([ROLES.CLINIC_OWNER]);

    const origin = request.headers.get("origin");
    const requestOrigin = new URL(request.url).origin;

    if (!origin || origin !== requestOrigin) {
      return errorResponse("Request not allowed.", 403);
    }

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return errorResponse("Invalid request.", 415);
    }

    const body = await readJsonBody(request, 2048);

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      typeof body.email !== "string"
    ) {
      return errorResponse("Please provide a valid email address.");
    }

    const email = body.email.trim().toLowerCase();

    if (!isValidEmail(email)) {
      return errorResponse("Please enter a valid email address.");
    }

    // Generate an internal password because users.password_hash
    // is NOT NULL. Receptionists do not receive or use this password.
    const internalPassword = randomBytes(48).toString("base64url");
    const internalPasswordHash = await hashPassword(internalPassword);

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Serialize account creation/updates for this clinic.
    const [clinics] = await connection.execute(
      `SELECT id
       FROM clinics
       WHERE id = ?
         AND is_active = 1
         AND archived_at IS NULL
       FOR UPDATE`,
      [owner.clinicId],
    );

    if (!clinics.length) {
      await connection.rollback();
      return errorResponse("Clinic is not active.", 403);
    }

    const [receptionists] = await connection.execute(
      `SELECT id, email
       FROM users
       WHERE clinic_id = ?
         AND role = 'receptionist'
       ORDER BY id ASC
       FOR UPDATE`,
      [owner.clinicId],
    );

    if (receptionists.length > 1) {
      await connection.rollback();

      return errorResponse(
        "Multiple Receptionist accounts exist. Please resolve them manually before continuing.",
        409,
      );
    }

    let receptionistId;
    let action;

    if (receptionists.length === 0) {
      const [result] = await connection.execute(
        `INSERT INTO users (
          clinic_id,
          name,
          email,
          password_hash,
          role,
          is_active
        )
        VALUES (?, 'Receptionist', ?, ?, 'receptionist', 1)`,
        [owner.clinicId, email, internalPasswordHash],
      );

      receptionistId = result.insertId;
      action = "receptionist_account_created";

      await connection.execute(
        `INSERT INTO receptionist_module_permissions (
          clinic_id,
          user_id,
          overview,
          appointments,
          live_queue,
          services_management,
          reports_analytics,
          clinic_settings
        )
        VALUES (?, ?, 0, 0, 0, 0, 0, 0)`,
        [owner.clinicId, receptionistId],
      );
    } else {
      receptionistId = receptionists[0].id;

      const oldEmail = receptionists[0].email.toLowerCase();

      if (oldEmail === email) {
        await connection.commit();

        return NextResponse.json({
          success: true,
          message: "Receptionist email is already up to date.",
        });
      }

      await connection.execute(
        `UPDATE users
         SET email = ?
         WHERE id = ?
           AND clinic_id = ?
           AND role = 'receptionist'`,
        [email, receptionistId, owner.clinicId],
      );

      // Immediately invalidate existing Receptionist sessions.
      await connection.execute(
        `UPDATE user_sessions
         SET revoked_at = NOW()
         WHERE user_id = ?
           AND revoked_at IS NULL`,
        [receptionistId],
      );

      // Old shift codes must not remain usable after an email change.
      await connection.execute(
        `UPDATE receptionist_shift_codes
         SET deactivated_at = NOW(),
             deactivated_by = ?
         WHERE user_id = ?
           AND clinic_id = ?
           AND deactivated_at IS NULL`,
        [owner.id, receptionistId, owner.clinicId],
      );

      action = "receptionist_email_updated";
    }

    await createAuditLog({
      actorUserId: owner.id,
      clinicId: owner.clinicId,
      action,
      entityType: "user",
      entityId: receptionistId,
      details: {
        email,
      },
      connection,
    });

    await connection.commit();

    return NextResponse.json({
      success: true,
      message:
        action === "receptionist_account_created"
          ? "Receptionist account created successfully."
          : "Receptionist email updated. Generate a new shift code before the next login.",
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
        // Preserve the original error.
      }
    }

    if (error instanceof AuthorizationError) {
      return errorResponse(error.message, error.status);
    }

    if (error instanceof RequestBodyError) {
      return errorResponse(error.message, error.status);
    }

    if (error.code === "ER_DUP_ENTRY") {
      return errorResponse(
        "This email address is already registered with another account.",
        409,
      );
    }

    console.error("Receptionist account update failed:", error.message);

    return errorResponse(
      "Unable to save Receptionist account. Please try again.",
      500,
    );
  } finally {
    connection?.release();
  }
}
