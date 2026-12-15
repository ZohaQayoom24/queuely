import { NextResponse } from "next/server";

import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import {
  createClinicSchema,
  updateClinicStatusSchema,
} from "@/validators/clinic";
import { createClinic } from "@/services/clinicCreationService";
import { updateClinicStatus } from "@/services/clinicStatusService";

export const runtime = "nodejs";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;

  return Boolean(origin && origin === requestOrigin);
}

export async function POST(request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const currentUser = await requireRole([ROLES.SUPER_ADMIN]);

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 8192);
    const validation = createClinicSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the clinic and Owner details.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `clinic-create:${currentUser.id}:${clientIp}`,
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

 const result = await createClinic({
   ...validation.data,
   createdBy: currentUser.id,
   ipAddress: clientIp,
 });

    return NextResponse.json(result, { status: 201 });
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
          message:
            "A record with these details already exists. Please check the submitted information.",
        },
        { status: 409 },
      );
    }

    console.error("Clinic creation API error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to create clinic. Please try again.",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const currentUser = await requireRole([ROLES.SUPER_ADMIN]);

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 2048);
    const validation = updateClinicStatusSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid clinic status request.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `clinic-status:${currentUser.id}:${clientIp}`,
      limit: 30,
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

    const result = await updateClinicStatus({
      ...validation.data,
      actorUserId: currentUser.id,
      ipAddress: clientIp,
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

    console.error("Clinic status API error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update clinic status. Please try again.",
      },
      { status: 500 },
    );
  }
}
