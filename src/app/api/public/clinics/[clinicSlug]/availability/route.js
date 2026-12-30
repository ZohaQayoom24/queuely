
import { NextResponse } from "next/server";

import {
  getPublicClinicAvailability,
  SchedulingInputError,
} from "@/services/schedulingService";

import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message, status = 400) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function GET(request, { params }) {
  try {
    const { clinicSlug } = await params;

    if (
      typeof clinicSlug !== "string" ||
      !clinicSlug.trim() ||
      clinicSlug.length > 150
    ) {
      return jsonError("Clinic not found.", 404);
    }

    const requestUrl = new URL(request.url);
    const date = requestUrl.searchParams.get("date");

    if (!date) {
      return jsonError(
        "Appointment date is required.",
        400,
      );
    }

    const rateLimit = await checkRateLimit({
      identifier: `public-availability:${getClientIp(request)}`,
      limit: 60,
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
          headers: {
            "Retry-After": "900",
            "Cache-Control": "no-store",
          },
        },
      );
    }

    const availability = await getPublicClinicAvailability({
      clinicSlug,
      date,
    });

    if (!availability) {
      return jsonError("Clinic not found.", 404);
    }

    return NextResponse.json(
      {
        success: true,
        data: availability,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    if (error instanceof SchedulingInputError) {
      return jsonError(error.message, 400);
    }

    console.error(
      "Public availability API error:",
      error.message,
    );

    return jsonError(
      "Unable to load available appointment slots.",
      500,
    );
  }
}