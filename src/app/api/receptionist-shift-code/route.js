import "server-only";

import { NextResponse } from "next/server";
import { randomInt, createHash } from "node:crypto";

import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { createAuditLog } from "@/lib/audit-log";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const response = (message, status = 400) =>
  NextResponse.json({ success: false, message }, { status });

function isSameOrigin(request) {
  const origin = request.headers.get("origin");

  return Boolean(origin && origin === new URL(request.url).origin);
}

function getPakistanDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function hashCode(code) {
  const pepper = process.env.SHIFT_CODE_PEPPER;

  if (!pepper || pepper.length < 32) {
    throw new Error("SHIFT_CODE_PEPPER is not configured.");
  }

  return createHash("sha256").update(`${pepper}:${code}`).digest("hex");
}

async function getReceptionist(connection, clinicId, lock = false) {
  const [users] = await connection.execute(
    `SELECT id, name, email, is_active
     FROM users
     WHERE clinic_id = ?
       AND role = 'receptionist'
     ORDER BY id ASC
     ${lock ? "FOR UPDATE" : ""}`,
    [clinicId],
  );

  if (users.length > 1) {
    return { conflict: true, user: null };
  }

  return {
    conflict: false,
    user: users[0] || null,
  };
}

// GET: Load the clinic's shared Receptionist account and code status.
export async function GET() {
  try {
    const owner = await requireRole([ROLES.CLINIC_OWNER]);

    const connection = await pool.getConnection();

    try {
      const { conflict, user } = await getReceptionist(
        connection,
        owner.clinicId,
      );

      if (conflict) {
        return response(
          "Multiple Receptionist accounts exist. Resolve them before continuing.",
          409,
        );
      }

      if (!user) {
        return NextResponse.json({
          success: true,
          receptionist: null,
          shiftCode: null,
        });
      }

      const [codes] = await connection.execute(
        `SELECT id, created_at, deactivated_at
         FROM receptionist_shift_codes
         WHERE user_id = ?
           AND clinic_id = ?
         ORDER BY id DESC
         LIMIT 1`,
        [user.id, owner.clinicId],
      );

      const latestCode = codes[0] || null;

      return NextResponse.json({
        success: true,
        receptionist: {
          id: user.id,
          name: user.name,
          email: user.email,
          isActive: Boolean(user.is_active),
        },
        shiftCode: latestCode
          ? {
              hasCode: true,
              isActive: latestCode.deactivated_at === null,
              createdAt: latestCode.created_at,
              deactivatedAt: latestCode.deactivated_at,
            }
          : null,
      });
    } finally {
      connection.release();
    }
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return response(error.message, error.status);
    }

    console.error("Shift code status failed:", error.message);
    return response("Unable to load shift code status.", 500);
  }
}

// POST: Generate a code for the clinic's single shared Receptionist account.
export async function POST(request) {
  let connection;

  try {
    const owner = await requireRole([ROLES.CLINIC_OWNER]);

    if (!isSameOrigin(request)) {
      return response("Request not allowed.", 403);
    }

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return response("Invalid request.", 415);
    }

    const rateLimit = await checkRateLimit({
      identifier: `shift-code-generate:owner:${owner.id}`,
      limit: 5,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many code generation requests. Try again later.",
        },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        },
      );
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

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
      return response("Clinic is not active.", 403);
    }

    const { conflict, user } = await getReceptionist(
      connection,
      owner.clinicId,
      true,
    );

    if (conflict) {
      await connection.rollback();
      return response(
        "Multiple Receptionist accounts exist. Resolve them first.",
        409,
      );
    }

    if (!user || Number(user.is_active) !== 1) {
      await connection.rollback();
      return response("Active Receptionist account not found.", 404);
    }

    const [existing] = await connection.execute(
      `SELECT id
       FROM receptionist_shift_codes
       WHERE user_id = ?
         AND clinic_id = ?
         AND deactivated_at IS NULL
       LIMIT 1
       FOR UPDATE`,
      [user.id, owner.clinicId],
    );

    if (existing.length) {
      await connection.rollback();

      return response(
        "An active shift code already exists. Deactivate it before generating another.",
        409,
      );
    }

    const code = String(randomInt(0, 1000000)).padStart(6, "0");

    await connection.execute(
      `INSERT INTO receptionist_shift_codes (
        clinic_id,
        user_id,
        code_hash,
        valid_for_date,
        created_by
      )
      VALUES (?, ?, ?, ?, ?)`,
      [owner.clinicId, user.id, hashCode(code), getPakistanDate(), owner.id],
    );

    await createAuditLog({
      actorUserId: owner.id,
      clinicId: owner.clinicId,
      action: "receptionist_shift_code_generated",
      entityType: "user",
      entityId: user.id,
      connection,
    });

    await connection.commit();

    return NextResponse.json({
      success: true,
      code,
      message: "Shift code generated successfully.",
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
      return response(error.message, error.status);
    }

    console.error("Shift code generation failed:", error.message);
    return response("Unable to generate shift code.", 500);
  } finally {
    connection?.release();
  }
}

// DELETE: Deactivate the active code and revoke Receptionist sessions.
export async function DELETE(request) {
  let connection;

  try {
    const owner = await requireRole([ROLES.CLINIC_OWNER]);

    if (!isSameOrigin(request)) {
      return response("Request not allowed.", 403);
    }

    const rateLimit = await checkRateLimit({
      identifier: `shift-code-deactivate:owner:${owner.id}`,
      limit: 10,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return response("Too many requests. Try again later.", 429);
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const { conflict, user } = await getReceptionist(
      connection,
      owner.clinicId,
      true,
    );

    if (conflict) {
      await connection.rollback();
      return response(
        "Multiple Receptionist accounts exist. Resolve them first.",
        409,
      );
    }

    if (!user) {
      await connection.rollback();
      return response("Receptionist account not found.", 404);
    }

    const [codes] = await connection.execute(
      `SELECT id
       FROM receptionist_shift_codes
       WHERE user_id = ?
         AND clinic_id = ?
         AND deactivated_at IS NULL
       ORDER BY id DESC
       LIMIT 1
       FOR UPDATE`,
      [user.id, owner.clinicId],
    );

    if (!codes.length) {
      await connection.rollback();
      return response("No active shift code found.", 404);
    }

    await connection.execute(
      `UPDATE receptionist_shift_codes
       SET deactivated_at = NOW(),
           deactivated_by = ?
       WHERE id = ?
         AND deactivated_at IS NULL`,
      [owner.id, codes[0].id],
    );

    await connection.execute(
      `UPDATE user_sessions
       SET revoked_at = NOW()
       WHERE user_id = ?
         AND revoked_at IS NULL`,
      [user.id],
    );

    await createAuditLog({
      actorUserId: owner.id,
      clinicId: owner.clinicId,
      action: "receptionist_shift_code_deactivated",
      entityType: "user",
      entityId: user.id,
      connection,
    });

    await connection.commit();

    return NextResponse.json({
      success: true,
      message: "Shift code deactivated and Receptionist sessions revoked.",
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
      return response(error.message, error.status);
    }

    console.error("Shift code deactivation failed:", error.message);
    return response("Unable to deactivate shift code.", 500);
  } finally {
    connection?.release();
  }
}
