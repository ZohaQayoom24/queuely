
import { NextResponse } from "next/server";

import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

import { publicAppointmentSchema } from "@/validators/publicAppointment";
import { createOnlineAppointment } from "@/services/appointmentService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = 30;
const RATE_WINDOW_SECONDS = 900;

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");

  return Boolean(origin && origin === new URL(request.url).origin);
}

function errorResponse(error) {
  if (error instanceof RequestBodyError) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: error.status },
    );
  }

  console.error("Public appointment API error:", error);

  return NextResponse.json(
    {
      success: false,
      message: "Unable to process your booking request.",
    },
    { status: 500 },
  );
}

export async function POST(request, { params }) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const { clinicSlug } = await params;

    if (
      typeof clinicSlug !== "string" ||
      !clinicSlug.trim() ||
      clinicSlug.length > 150
    ) {
      return NextResponse.json(
        { success: false, message: "Clinic not found." },
        { status: 404 },
      );
    }

    const ipAddress = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `public-appointment:${clinicSlug}:${ipAddress}`,
      limit: RATE_LIMIT,
      windowSeconds: RATE_WINDOW_SECONDS,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Too many booking attempts. Please try again after 15 minutes.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(RATE_WINDOW_SECONDS),
            "Cache-Control": "no-store",
          },
        },
      );
    }

    const body = await readJsonBody(request, 4096);

    const validation = publicAppointmentSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check your appointment details.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const result = await createOnlineAppointment({
      clinicSlug,
      ipAddress,
      data: validation.data,
    });

    return NextResponse.json(result, {
      status: result.status || (result.duplicate ? 200 : 201),
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
