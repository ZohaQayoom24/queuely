import { NextResponse } from "next/server";

import {
  AuthorizationError,
  requireClinicModuleAccess,
} from "@/lib/authorization";
import { getLiveQueue } from "@/services/liveQueueService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POLL_INTERVAL = 2000;
const HEARTBEAT_INTERVAL = 15000;
const STREAM_DURATION = 55000;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function GET(request) {
  try {
    const access = await requireClinicModuleAccess("live_queue");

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
        closed = true;
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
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
