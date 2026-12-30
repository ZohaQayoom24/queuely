
import { NextResponse } from "next/server";

import {
  requireClinicModuleAccess,
  AuthorizationError,
} from "@/lib/authorization";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { createAppointmentSchema } from "@/validators/appointment";
import {
  createAppointment,
  getAppointments,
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

  console.error("Appointments API error:", error);

  return NextResponse.json(
    { success: false, message: "Unable to process appointment request." },
    { status: 500 },
  );
}

export async function GET(request) {
  try {
    const access = await requireClinicModuleAccess("appointments");
    const params = new URL(request.url).searchParams;

    const date = params.get("date") || null;
    const status = params.get("status") || null;
    const search = (params.get("search") || "").trim().slice(0, 80);

    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { success: false, message: "Invalid date filter." },
        { status: 400 },
      );
    }

    const allowedStatuses = [
      "waiting",
      "called",
      "in_service",
      "completed",
      "no_show",
      "skipped",
      "cancelled",
      "pending_confirmation",
    ];

    if (status && !allowedStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, message: "Invalid status filter." },
        { status: 400 },
      );
    }

    const appointments = await getAppointments({
      clinicId: access.clinicId,
      role: access.role,
      date,
      status,
      search,
    });

    return NextResponse.json(
      { success: true, appointments },
      { headers: { "Cache-Control": "no-store" } },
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

    const access = await requireClinicModuleAccess("appointments");

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 4096);
    const validation = createAppointmentSchema.safeParse(body);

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
      identifier: `appointment-create:${access.userId}:${ipAddress}`,
      limit: 20,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Try again later." },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        },
      );
    }

    const result = await createAppointment({
      clinicId: access.clinicId,
      userId: access.userId,
      ipAddress,
      data: validation.data,
    });

    return NextResponse.json(result, {
      status: result.status || (result.duplicate ? 200 : 201),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
