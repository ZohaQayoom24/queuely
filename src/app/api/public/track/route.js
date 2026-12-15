import { NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { getPublicTokenTracking } from "@/services/publicTrackingService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const url = new URL(request.url);

    const clinicSlug = url.searchParams.get("clinic");
    const tokenNumber = Number(url.searchParams.get("token"));
    const phoneLastFour = url.searchParams.get("last4");

    const rateLimit = await checkRateLimit({
      identifier: `public-track:${getClientIp(request)}`,
      limit: 30,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many attempts. Try again later." },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        },
      );
    }

    const tracking = await getPublicTokenTracking({
      clinicSlug,
      tokenNumber,
      phoneLastFour,
    });

    if (!tracking) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Token not found or not yet confirmed. Check your details and try again.",
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { success: true, tracking },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    console.error("Public token tracking error:", error.message);

    return NextResponse.json(
      { success: false, message: "Unable to track your token right now." },
      { status: 500 },
    );
  }
}