import { NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/validators/auth";
import { loginUser } from "@/services/authService";
import { createSession, revokeSession } from "@/services/sessionService";
import { setSessionCookie } from "@/lib/session-cookie";
import { getClientIp } from "@/lib/client-ip";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { verifyReceptionistShiftCode } from "@/lib/receptionist-shift";

export const runtime = "nodejs";

export async function POST(request) {
  let pendingSessionToken = null;

  try {
    const origin = request.headers.get("origin");
    const requestOrigin = new URL(request.url).origin;

    if (!origin || origin !== requestOrigin) {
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

    const body = await readJsonBody(request, 4096);
    const validation = loginSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check your login details.",
        },
        { status: 400 },
      );
    }

    const { email, password, shiftCode } = validation.data;
    const clientIp = getClientIp(request);

    const ipLimit = await checkRateLimit({
      identifier: `login-ip:${clientIp}`,
      limit: 30,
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

    const accountLimit = await checkRateLimit({
      identifier: `login-account:${email}`,
      limit: 10,
      windowSeconds: 900,
    });

    if (!accountLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many login requests. Please try again later.",
        },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        },
      );
    }

    const result = await loginUser(email, password);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          message: result.message,
        },
        { status: 401 },
      );
    }

    const authenticatedUser = result.user;

    if (!authenticatedUser?.id || !authenticatedUser?.role) {
      return NextResponse.json(
        {
          success: false,
          message: "Unable to process login. Please try again.",
        },
        { status: 500 },
      );
    }

    // Verify Receptionist shift code BEFORE creating a session.
    if (authenticatedUser.role === "receptionist") {
      if (!shiftCode) {
        return NextResponse.json(
          {
            success: false,
            message: "Daily shift code is required.",
          },
          { status: 401 },
        );
      }

      const validCode = await verifyReceptionistShiftCode(
        authenticatedUser.id,
        shiftCode,
      );

      if (!validCode) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid or inactive shift code.",
          },
          { status: 401 },
        );
      }
    }

    // Create session only after all required authentication succeeds.
    const session = await createSession(authenticatedUser.id);

    pendingSessionToken = session.token;

    await setSessionCookie(session.token, session.expiresAt);

    // Cookie successfully set; no pending session remains.
    pendingSessionToken = null;

    return NextResponse.json({
      success: true,
      message: "Login successful.",
    });
  } catch (error) {
    if (pendingSessionToken) {
      try {
        await revokeSession(pendingSessionToken);
      } catch (revokeError) {
        console.error(
          "Pending session revocation failed:",
          revokeError.message,
        );
      }
    }

    if (error instanceof RequestBodyError) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: error.status },
      );
    }

    console.error("Login API error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to process login. Please try again.",
      },
      { status: 500 },
    );
  }
}
