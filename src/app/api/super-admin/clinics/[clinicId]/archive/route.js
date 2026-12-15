import { NextResponse } from "next/server";

import { requireRole, AuthorizationError } from "@/lib/authorization";

import { ROLES } from "@/constants/roles";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { archiveClinic } from "@/services/clinicArchiveService";

export const runtime = "nodejs";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;

  return Boolean(origin && origin === requestOrigin);
}

export async function POST(request, context) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const currentUser = await requireRole([ROLES.SUPER_ADMIN]);

    const { clinicId } = await context.params;
    const parsedClinicId = Number(clinicId);

    if (!Number.isSafeInteger(parsedClinicId) || parsedClinicId <= 0) {
      return NextResponse.json(
        { success: false, message: "Invalid clinic ID." },
        { status: 400 },
      );
    }

    const rateLimit = await checkRateLimit({
      identifier: `clinic-archive:${currentUser.id}:${getClientIp(request)}`,
      limit: 10,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many requests. Please try again later.",
        },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        },
      );
    }

    const result = await archiveClinic({
      clinicId: parsedClinicId,
      actorUserId: currentUser.id,
      ipAddress: getClientIp(request),
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, message: result.message },
        { status: result.status || 400 },
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status },
      );
    }

    console.error("Clinic archive API error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to archive clinic. Please try again.",
      },
      { status: 500 },
    );
  }
}
