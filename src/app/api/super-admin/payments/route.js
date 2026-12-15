import { NextResponse } from "next/server";

import { requireRole, AuthorizationError } from "@/lib/authorization";

import { ROLES } from "@/constants/roles";

import { readJsonBody, RequestBodyError } from "@/lib/request-body";

import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

import { createPaymentSchema } from "@/validators/payment";

import {
  createSubscriptionPayment,
  getSuperAdminPayments,
} from "@/services/paymentService";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;

  return Boolean(origin && origin === requestOrigin);
}

function verifyJsonContentType(request) {
  const contentType = request.headers.get("content-type") || "";

  return /^application\/json(?:\s*;|$)/i.test(contentType);
}

function handleKnownError(error) {
  if (error instanceof AuthorizationError) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      { status: error.status },
    );
  }

  if (error instanceof RequestBodyError) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      { status: error.status || 400 },
    );
  }

  return null;
}

// GET: Fetch subscription payment records.
export async function GET() {
  try {
    await requireRole([ROLES.SUPER_ADMIN]);

    const payments = await getSuperAdminPayments();

    return NextResponse.json({
      success: true,
      payments,
    });
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    console.error("Super Admin payments GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch payment records.",
      },
      { status: 500 },
    );
  }
}

// POST: Record a subscription payment.
export async function POST(request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request origin.",
        },
        { status: 403 },
      );
    }

    const currentUser = await requireRole([ROLES.SUPER_ADMIN]);

    if (!verifyJsonContentType(request)) {
      return NextResponse.json(
        {
          success: false,
          message: "Content-Type must be application/json.",
        },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 4096);

    const validation = createPaymentSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid payment information.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `payment-create:${currentUser.id}:${clientIp}`,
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
          headers: {
            "Retry-After": "900",
          },
        },
      );
    }

    const payment = await createSubscriptionPayment({
      ...validation.data,
      recordedBy: currentUser.id,
      ipAddress: clientIp,
    });

    return NextResponse.json(payment, { status: 201 });
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    if (
      error.message ===
      "The selected subscription does not belong to this clinic."
    ) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: 400 },
      );
    }

    console.error("Super Admin payments POST error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to record payment.",
      },
      { status: 500 },
    );
  }
}
