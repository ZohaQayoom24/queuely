import { NextResponse } from "next/server";

import { requireRole, AuthorizationError } from "@/lib/authorization";

import { ROLES } from "@/constants/roles";

import { readJsonBody, RequestBodyError } from "@/lib/request-body";

import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

import { updatePlatformSettingsSchema } from "@/validators/platformSettings";

import {
  getPlatformSettings,
  updatePlatformSettings,
} from "@/services/platformSettingsService";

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

// GET: Fetch platform settings.
export async function GET() {
  try {
    await requireRole([ROLES.SUPER_ADMIN]);

    const settings = await getPlatformSettings();

    return NextResponse.json(
      {
        success: true,
        settings,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    console.error("Super Admin settings GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch platform settings.",
      },
      { status: 500 },
    );
  }
}

// POST: Update platform settings.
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

    const validation = updatePlatformSettingsSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid platform settings.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `platform-settings:${currentUser.id}:${clientIp}`,
      limit: 20,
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

    const result = await updatePlatformSettings({
      actorUserId: currentUser.id,
      settings: validation.data,
      ipAddress: clientIp,
    });

    return NextResponse.json({
      success: true,
      message: "Platform settings updated successfully.",
      updatedKeys: result.updatedKeys,
    });
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    console.error("Super Admin settings POST error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update platform settings.",
      },
      { status: 500 },
    );
  }
}
