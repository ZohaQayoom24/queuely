import { NextResponse } from "next/server";

import { passwordSetupSchema } from "@/validators/password-setup";
import { activateAccount } from "@/services/activateAccountService";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    // 1. Same-origin protection
    const origin = request.headers.get("origin");
    const requestOrigin = new URL(request.url).origin;

    if (!origin || origin !== requestOrigin) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    // 2. JSON only
    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    // 3. Request size limit
    const body = await readJsonBody(request, 4096);

    // 4. Validate input
    const validation = passwordSetupSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide a valid setup link and password.",
        },
        { status: 400 },
      );
    }

    const { token, password } = validation.data;

    // 5. IP-based rate limiting
    const ipLimit = await checkRateLimit({
      identifier: `password-setup-ip:${getClientIp(request)}`,
      limit: 20,
      windowSeconds: 900,
    });

    if (!ipLimit.allowed) {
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

    // 6. Activate account
    await activateAccount(token, password);

    return NextResponse.json({
      success: true,
      message: "Account activated successfully. You can now log in.",
    });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status },
      );
    }

    // Expected invalid/expired/used token errors
    if (
      error.message === "Invalid or expired setup link." ||
      error.message === "Account is already active." ||
      error.message === "Account activation is not allowed."
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "This setup link is invalid or has expired.",
        },
        { status: 400 },
      );
    }

    console.error("Password setup API error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to set up password. Please try again.",
      },
      { status: 500 },
    );
  }
}
