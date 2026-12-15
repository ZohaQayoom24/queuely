import { NextResponse } from "next/server";

import { AuthorizationError } from "@/lib/authorization";
import { requireClinicModuleAccess } from "@/lib/authorization";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

import { liveQueueActionSchema } from "@/validators/liveQueue";

import {
  QueueError,
  getLiveQueue,
  callNextPatient,
  recallToken,
  startConsultation,
  completeToken,
  skipToken,
  updateTokenPriority,
  setQueuePaused,
} from "@/services/liveQueueService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;

  return Boolean(origin && origin === requestOrigin);
}

function handleKnownError(error) {
  if (
    error instanceof AuthorizationError ||
    error instanceof RequestBodyError ||
    error instanceof QueueError
  ) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      {
        status: error.status,
      },
    );
  }

  return null;
}

// GET: Fetch today's live queue.
export async function GET() {
  try {
    const access = await requireClinicModuleAccess("live_queue");

    const queue = await getLiveQueue({
      clinicId: access.clinicId,
    });

    return NextResponse.json(
      {
        success: true,
        queue,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    console.error("Live Queue GET error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch the live queue.",
      },
      { status: 500 },
    );
  }
}

// POST: Perform a queue action.
export async function POST(request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        {
          success: false,
          message: "Request not allowed.",
        },
        { status: 403 },
      );
    }

    const access = await requireClinicModuleAccess("live_queue");

    const contentType = request.headers.get("content-type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return NextResponse.json(
        {
          success: false,
          message: "Content-Type must be application/json.",
        },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 4096);

    const validation = liveQueueActionSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid queue action.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `live-queue:${access.clinicId}:${access.userId}:${clientIp}`,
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
          },
        },
      );
    }

    const action = validation.data;
    const common = {
      clinicId: access.clinicId,
      userId: access.userId,
    };

    let result;
    let message;

    switch (action.action) {
      case "call_next":
        result = await callNextPatient(common);
        message = `Token #${result.tokenNumber} called successfully.`;
        break;

      case "recall":
        result = await recallToken({
          ...common,
          tokenId: action.tokenId,
        });
        message = `Token #${result.tokenNumber} recalled successfully.`;
        break;

      case "start":
        result = await startConsultation({
          ...common,
          tokenId: action.tokenId,
        });
        message = `Consultation started for token #${result.tokenNumber}.`;
        break;

      case "complete":
        result = await completeToken({
          ...common,
          tokenId: action.tokenId,
        });
        message = `Token #${result.tokenNumber} completed successfully.`;
        break;

      case "skip":
        result = await skipToken({
          ...common,
          tokenId: action.tokenId,
        });
        message = `Token #${result.tokenNumber} skipped successfully.`;
        break;

      case "priority":
        result = await updateTokenPriority({
          ...common,
          tokenId: action.tokenId,
          priorityLevel: action.priorityLevel,
        });
        message = "Token priority updated successfully.";
        break;

      case "pause":
        result = await setQueuePaused({
          ...common,
          paused: action.paused,
        });
        message = action.paused
          ? "Queue paused successfully."
          : "Queue resumed successfully.";
        break;

      default:
        return NextResponse.json(
          {
            success: false,
            message: "Unsupported queue action.",
          },
          { status: 400 },
        );
    }

    return NextResponse.json({
      success: true,
      message,
      result,
    });
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    console.error("Live Queue POST error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to process the queue action. Please try again.",
      },
      { status: 500 },
    );
  }
}
