import { NextResponse } from "next/server";

import {
  requireClinicModuleAccess,
  AuthorizationError,
} from "@/lib/authorization";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { updateServiceSchema } from "@/validators/service";
import {
  updateClinicService,
  deleteClinicService,
} from "@/services/clinicServiceManagement";

export const runtime = "nodejs";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

function validateServiceId(value) {
  if (!/^[1-9]\d*$/.test(value)) return null;

  const id = Number(value);

  return Number.isSafeInteger(id) ? id : null;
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

  if (error.code === "ER_ROW_IS_REFERENCED_2") {
    return NextResponse.json(
      {
        success: false,
        message:
          "This service is linked to existing records. Deactivate it instead.",
      },
      { status: 409 },
    );
  }

  console.error("Clinic service item API error:", error.message);

  return NextResponse.json(
    { success: false, message: "Unable to process this service request." },
    { status: 500 },
  );
}

export async function PATCH(request, context) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const access = await requireClinicModuleAccess("services_management");
    const { serviceId: rawId } = await context.params;
    const serviceId = validateServiceId(rawId);

    if (!serviceId) {
      return NextResponse.json(
        { success: false, message: "Invalid service ID." },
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

    const body = await readJsonBody(request, 4096);
    const validation = updateServiceSchema.safeParse(body);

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
      identifier: `clinic-services-update:${access.userId}:${clientIp}`,
      limit: 30,
      windowSeconds: 900,
    });

    if (!limit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Try again later." },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const result = await updateClinicService({
      clinicId: access.clinicId,
      actorUserId: access.userId,
      serviceId,
      ...validation.data,
      ipAddress: clientIp,
    });

    if (!result.success) {
      return NextResponse.json(result, { status: result.status || 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request, context) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const access = await requireClinicModuleAccess("services_management");
    const { serviceId: rawId } = await context.params;
    const serviceId = validateServiceId(rawId);

    if (!serviceId) {
      return NextResponse.json(
        { success: false, message: "Invalid service ID." },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);

    const limit = await checkRateLimit({
      identifier: `clinic-services-delete:${access.userId}:${clientIp}`,
      limit: 10,
      windowSeconds: 900,
    });

    if (!limit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Try again later." },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const result = await deleteClinicService({
      clinicId: access.clinicId,
      actorUserId: access.userId,
      serviceId,
      ipAddress: clientIp,
    });

    if (!result.success) {
      return NextResponse.json(result, { status: result.status || 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
