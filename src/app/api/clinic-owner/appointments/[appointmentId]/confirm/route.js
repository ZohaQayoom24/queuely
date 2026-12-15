import { NextResponse } from "next/server";
import {
  requireClinicModuleAccess,
  AuthorizationError,
} from "@/lib/authorization";
import { confirmOnlineAppointment } from "@/services/appointmentService";

function jsonResponse(success, message, status) {
  return NextResponse.json(
    { success, message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");

  if (!origin || !host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request, { params }) {
  try {
    // 1. Same-origin protection
    if (!isSameOrigin(request)) {
      return jsonResponse(false, "Invalid request origin.", 403);
    }

    // 2. Require appointments permission (owner or authorized receptionist).
    const access = await requireClinicModuleAccess("appointments");

    // 4. Validate appointment ID
    const { appointmentId } = await params;

    if (!/^[1-9]\d*$/.test(String(appointmentId))) {
      return jsonResponse(false, "Invalid appointment ID.", 400);
    }

    const numericId = Number(appointmentId);

    if (!Number.isSafeInteger(numericId)) {
      return jsonResponse(false, "Invalid appointment ID.", 400);
    }

    // 5. Resolve clinic from authenticated session
    const clinicId = Number(access.clinicId);

    if (!Number.isSafeInteger(clinicId) || clinicId <= 0) {
      return jsonResponse(false, "Clinic access could not be verified.", 403);
    }

    // 6. Record request IP for audit
    const forwardedFor = request.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor
      ? forwardedFor.split(",")[0].trim().slice(0, 45)
      : null;

    // 7. Confirm payment and move appointment into live queue
    const result = await confirmOnlineAppointment({
      clinicId,
      userId: access.userId,
      ipAddress,
      appointmentId: numericId,
    });

    if (!result.success) {
      return jsonResponse(false, result.message, result.status || 400);
    }

    return NextResponse.json(
      {
        success: true,
        message: result.message,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return jsonResponse(false, error.message, error.status);
    }
    console.error("Online appointment confirmation failed:", error);

    return jsonResponse(
      false,
      "Unable to confirm appointment. Please try again.",
      500,
    );
  }
}
