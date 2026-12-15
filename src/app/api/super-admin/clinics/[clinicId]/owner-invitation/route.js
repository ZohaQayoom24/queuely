import { NextResponse } from "next/server";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { resendClinicOwnerInvitation } from "@/services/ownerInvitationService";

export const runtime = "nodejs";

export async function POST(request, context) {
  try {
    const origin = request.headers.get("origin");
    const requestOrigin = new URL(request.url).origin;

    if (!origin || origin !== requestOrigin) {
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

    const rateLimit = await checkRateLimit({
      identifier: `owner-invitation:${currentUser.id}:${getClientIp(request)}`,
      limit: 5,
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

    await resendClinicOwnerInvitation({
      clinicId: parsedClinicId,
    });

    return NextResponse.json({
      success: true,
      message: "Owner invitation email sent successfully.",
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status },
      );
    }

    if (error.message === "Invalid clinic ID.") {
      return NextResponse.json(
        { success: false, message: "Invalid clinic ID." },
        { status: 400 },
      );
    }

    if (
      error.message === "Inactive Owner account was not found for this clinic."
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "An eligible inactive Owner account was not found.",
        },
        { status: 404 },
      );
    }

    console.error("Owner invitation resend API error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to resend invitation. Please try again.",
      },
      { status: 500 },
    );
  }
}
  