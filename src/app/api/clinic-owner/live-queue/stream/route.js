import { NextResponse } from "next/server";

import {
  AuthorizationError,
  requireClinicModuleAccess,
} from "@/lib/authorization";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { getLiveQueue } from "@/services/liveQueueService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POLL_INTERVAL = 3000;
const HEARTBEAT_INTERVAL = 15000;
const STREAM_DURATION = 55000;
const MAX_CONCURRENT_STREAMS = 5;

let activeStreamCount = 0;

function incrementStream() {
  activeStreamCount += 1;
  return activeStreamCount;
}

function decrementStream() {
  activeStreamCount = Math.max(0, activeStreamCount - 1);
  return activeStreamCount;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function GET(request) {
  try {
    const access = await requireClinicModuleAccess("live_queue");

    const clientIp = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `live-queue-stream:${access.clinicId}:${access.userId}:${clientIp}`,
      limit: 20,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many live queue connections." },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        },
      );
    }

    if (activeStreamCount >= MAX_CONCURRENT_STREAMS) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many active live queue connections. Please try again later.",
        },
        {
          status: 429,
          headers: { "Retry-After": "30" },
        },
      );
    }

    const encoder = new TextEncoder();

    let closed = false;
    let lastSnapshot = "";
    let lastHeartbeat = Date.now();

    const stream = new ReadableStream({
      async start(controller) {
        const send = (event, data) => {
          if (closed || request.signal.aborted) return;

          controller.enqueue(
            encoder.encode(
              `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`,
            ),
          );
        };

        const close = () => {
          if (closed) return;

          closed = true;

          decrementStream();

          try {
            controller.close();
          } catch {
            // Connection may already be closed.
          }
        };

        const handleAbort = () => close();

        request.signal.addEventListener("abort", handleAbort, {
          once: true,
        });

        try {
          controller.enqueue(encoder.encode("retry: 3000\n\n"));

          const startedAt = Date.now();

          while (
            !closed &&
            !request.signal.aborted &&
            Date.now() - startedAt < STREAM_DURATION
          ) {
            const queue = await getLiveQueue({
              clinicId: access.clinicId,
            });

            if (closed || request.signal.aborted) break;

            const snapshot = JSON.stringify(queue);

            if (snapshot !== lastSnapshot) {
              lastSnapshot = snapshot;

              send("queue", queue);
            }

            const now = Date.now();

            if (now - lastHeartbeat >= HEARTBEAT_INTERVAL) {
              send("heartbeat", {
                timestamp: new Date().toISOString(),
              });

              lastHeartbeat = now;
            }

            await wait(POLL_INTERVAL);
          }
        } catch (error) {
          if (!closed && !request.signal.aborted) {
            send("stream-error", {
              message: "Live queue connection interrupted.",
            });
          }
        } finally {
          request.signal.removeEventListener("abort", handleAbort);
          close();
        }
      },

      cancel() {
        close();
      },
    });

    incrementStream();

    let streamReturned = false;
    try {
      const response = new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
      });
      streamReturned = true;
      return response;
    } finally {
      if (!streamReturned) {
        decrementStream();
      }
    }
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: error.status },
      );
    }

    console.error("Live Queue SSE error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to establish live queue connection.",
      },
      { status: 500 },
    );
  }
}
