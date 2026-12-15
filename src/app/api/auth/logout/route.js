import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { SESSION_COOKIE_NAME, clearSessionCookie } from "@/lib/session-cookie";

import { revokeSession } from "@/services/sessionService";
import { hashSessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    // Same-origin protection
    const origin = request.headers.get("origin");
    const requestOrigin = new URL(request.url).origin;

    if (!origin || origin !== requestOrigin) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    if (token) {
      // Validate token format before revoking
      hashSessionToken(token);

      await revokeSession(token);
    }

    // Clear browser cookie
    await clearSessionCookie();

    return NextResponse.json({
      success: true,
      message: "Logout successful.",
    });
  } catch (error) {
    console.error("Logout API error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to complete logout.",
      },
      { status: 500 },
    );
  }
}
