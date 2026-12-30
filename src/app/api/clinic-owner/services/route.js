import { NextResponse } from "next/server";

import {
  requireClinicModuleAccess,
  AuthorizationError,
} from "@/lib/authorization";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { createServiceSchema } from "@/validators/service";
import {
  getClinicServices,
  createClinicService,
} from "@/services/clinicServiceManagement";

export const runtime = "nodejs";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

function errorResponse(error) {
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
        message: "A service with this name already exists in your clinic.",
      },
      { status: 409 },
    );
  }

  console.error("Clinic services API error:", error.message);

  return NextResponse.json(
    { success: false, message: "Unable to process services request." },
    { status: 500 },
  );
}

export async function GET(request) {
  try {
    const access = await requireClinicModuleAccess([
      "appointments",
      "services_management",
    ]);

    const services = await getClinicServices(access.clinicId);

    return NextResponse.json(
      {
        success: true,
        services,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const access = await requireClinicModuleAccess("services_management");

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 4096);
    const validation = createServiceSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the service details.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);

    const limit = await checkRateLimit({
      identifier: `clinic-services-create:${access.userId}:${clientIp}`,
      limit: 20,
      windowSeconds: 900,
    });

    if (!limit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Try again later." },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const result = await createClinicService({
      clinicId: access.clinicId,
      actorUserId: access.userId,
      ...validation.data,
      ipAddress: clientIp,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
