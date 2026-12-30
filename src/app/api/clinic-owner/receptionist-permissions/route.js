import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { createAuditLog } from "@/lib/audit-log";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";

const MODULES = [
  "overview",
  "appointments",
  "live_queue",
  "services_management",
];

function fail(message, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

async function findReceptionist(clinicId, db = pool, lock = false) {
  const [rows] = await db.execute(
    `SELECT id, name, email
     FROM users
     WHERE clinic_id = ?
       AND role = 'receptionist'
       AND is_active = 1
     ORDER BY id ASC
     ${lock ? "FOR UPDATE" : ""}`,
    [clinicId],
  );

  if (rows.length > 1) {
    return { conflict: true, user: null };
  }

  return {
    conflict: false,
    user: rows[0] || null,
  };
}

export async function GET() {
  try {
    const owner = await requireRole([ROLES.CLINIC_OWNER]);

    if (!owner.clinicId) {
      return fail("Clinic account is not configured.", 403);
    }

    const { conflict, user } = await findReceptionist(owner.clinicId);

    if (conflict) {
      return fail(
        "Multiple active receptionist accounts exist. Resolve them before continuing.",
        409,
      );
    }

    if (!user) {
      return NextResponse.json({
        success: true,
        data: null,
      });
    }

    const [permissions] = await pool.execute(
      `SELECT
         overview,
         appointments,
         live_queue,
         services_management
       FROM receptionist_module_permissions
       WHERE clinic_id = ?
         AND user_id = ?
       LIMIT 1`,
      [owner.clinicId, user.id],
    );

    const saved = permissions[0] || {};

    return NextResponse.json(
      {
        success: true,
        data: {
          id: user.id,
          name: user.name,
          email: user.email,
          permissions: Object.fromEntries(
            MODULES.map((module) => [module, Boolean(saved[module])]),
          ),
          profileAccess: true,
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return fail(error.message, error.status);
    }

    console.error("Permissions GET failed:", error.message);
    return fail("Unable to load receptionist permissions.", 500);
  }
}

export async function PUT(request) {
  let connection;

  try {
    const owner = await requireRole([ROLES.CLINIC_OWNER]);

    if (!owner.clinicId) {
      return fail("Clinic account is not configured.", 403);
    }

    if (!sameOrigin(request)) {
      return fail("Request not allowed.", 403);
    }

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return fail("JSON content type required.", 415);
    }

    const body = await readJsonBody(request, 4096);

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      !body.permissions ||
      typeof body.permissions !== "object" ||
      Array.isArray(body.permissions)
    ) {
      return fail("Invalid permission data.");
    }

    const suppliedKeys = Object.keys(body.permissions);

    if (
      suppliedKeys.length !== MODULES.length ||
      MODULES.some((module) => typeof body.permissions[module] !== "boolean") ||
      suppliedKeys.some((key) => !MODULES.includes(key))
    ) {
      return fail("Provide all four valid receptionist permissions.");
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const { conflict, user } = await findReceptionist(
      owner.clinicId,
      connection,
      true,
    );

    if (conflict) {
      await connection.rollback();
      return fail(
        "Multiple active receptionist accounts exist. Resolve them before continuing.",
        409,
      );
    }

    if (!user) {
      await connection.rollback();
      return fail("No active receptionist account found.", 404);
    }

    const p = body.permissions;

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
       VALUES (?, ?, ?, ?, ?, ?, 0, 0)
       ON DUPLICATE KEY UPDATE
         overview = VALUES(overview),
         appointments = VALUES(appointments),
         live_queue = VALUES(live_queue),
         services_management = VALUES(services_management),
         reports_analytics = 0,
         clinic_settings = 0`,
      [
        owner.clinicId,
        user.id,
        Number(p.overview),
        Number(p.appointments),
        Number(p.live_queue),
        Number(p.services_management),
      ],
    );

    await createAuditLog({
      actorUserId: owner.id,
      clinicId: owner.clinicId,
      action: "receptionist_permissions_updated",
      entityType: "user",
      entityId: user.id,
      details: {
        ...p,
        reports_analytics: false,
        clinic_settings: false,
      },
      connection,
    });

    await connection.commit();

    return NextResponse.json({
      success: true,
      message: "Receptionist permissions updated.",
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {}
    }

    if (error instanceof AuthorizationError) {
      return fail(error.message, error.status);
    }

    if (error instanceof RequestBodyError) {
      return fail(error.message, error.status);
    }

    console.error("Permissions PUT failed:", error.message);
    return fail("Unable to update receptionist permissions.", 500);
  } finally {
    connection?.release();
  }
}
