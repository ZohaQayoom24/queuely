import { NextResponse } from "next/server";

import { requireRole, AuthorizationError } from "@/lib/authorization";

import { ROLES } from "@/constants/roles";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { updateClinicSchema } from "@/validators/clinic";
import { updateClinicDetails } from "@/services/clinicUpdateService";

export const runtime = "nodejs";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;

  return Boolean(origin && origin === requestOrigin);
}

export async function PATCH(request, context) {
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

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 8192);
    const validation = updateClinicSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the clinic details.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `clinic-update:${currentUser.id}:${clientIp}`,
      limit: 20,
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

    const result = await updateClinicDetails({
      clinicId: parsedClinicId,
      ...validation.data,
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

    if (error instanceof RequestBodyError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status },
      );
    }

    if (error.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        {
          success: false,
          message: "A record with these details already exists.",
        },
        { status: 409 },
      );
    }

    console.error("Clinic update API error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update clinic details. Please try again.",
      },
      { status: 500 },
    );
  }
}
