import { NextResponse } from "next/server";

import {
  requireClinicModuleAccess,
  AuthorizationError,
} from "@/lib/authorization";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { updateAppointmentSchema } from "@/validators/appointment";
import {
  updateAppointment,
  deleteAppointment,
} from "@/services/appointmentService";

export const runtime = "nodejs";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

function errorResponse(error) {
  if (
    error instanceof AuthorizationError ||
    error instanceof RequestBodyError
  ) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: error.status },
    );
  }

  console.error("Appointment details API error:", error.message);

  return NextResponse.json(
    { success: false, message: "Unable to process appointment request." },
    { status: 500 },
  );
}

async function getOwnerAndAppointmentId(request, context) {
  const access = await requireClinicModuleAccess("appointments");
  const { appointmentId } = await context.params;

  if (!/^[1-9]\d{0,19}$/.test(appointmentId)) {
    return {
      response: NextResponse.json(
        { success: false, message: "Invalid appointment ID." },
        { status: 400 },
      ),
    };
  }

  if (!access.clinicId) {
    throw new AuthorizationError("No clinic is assigned to this account.", 403);
  }

  return {
    userId: access.userId,
    clinicId: access.clinicId,
    appointmentId,
  };
}

export async function PATCH(request, context) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const access = await getOwnerAndAppointmentId(request, context);
    if (access.response) return access.response;

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 4096);
    const validation = updateAppointmentSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the appointment details.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const ipAddress = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `appointment-update:${access.userId}:${ipAddress}`,
      limit: 30,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Try again later." },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const result = await updateAppointment({
      ...access,
      ipAddress,
      data: validation.data,
    });

    return NextResponse.json(result, {
      status: result.status || 200,
    });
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

    const access = await getOwnerAndAppointmentId(request, context);
    if (access.response) return access.response;

    const ipAddress = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `appointment-delete:${access.userId}:${ipAddress}`,
      limit: 15,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Try again later." },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const result = await deleteAppointment({
      ...access,
      ipAddress,
    });

    return NextResponse.json(result, {
      status: result.status || 200,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
