
import { NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { getPublicTokenTracking } from "@/services/publicTrackingService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POLL_INTERVAL = 5000;
const STREAM_DURATION = 55000;
const HEARTBEAT_INTERVAL = 15000;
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
  const url = new URL(request.url);

  const clinicSlug = url.searchParams.get("clinic");
  const trackingCode = url.searchParams.get("code");

  try {
    const clientIp = getClientIp(request);

    const rateLimit = await checkRateLimit({
      identifier: `public-track-stream:${trackingCode}:${clientIp}`,
      limit: 20,
      windowSeconds: 900,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many tracking connections." },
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
          message: "Too many active tracking connections. Please try again later.",
        },
        {
          status: 429,
          headers: { "Retry-After": "30" },
        },
      );
    }

    const initial = await getPublicTokenTracking({
      clinicSlug,
      trackingCode,
    });

    if (!initial) {
      return NextResponse.json(
        {
          success: false,
          message: "Tracking code is invalid or no longer available.",
        },
        { status: 404 },
      );
    }

    const encoder = new TextEncoder();

    let closed = false;
    let lastSnapshot = JSON.stringify(initial);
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
            // Connection already closed.
          }
        };

        const onAbort = () => close();

        request.signal.addEventListener("abort", onAbort, {
          once: true,
        });

        try {
          controller.enqueue(
            encoder.encode("retry: 3000\n\n"),
          );

          send("tracking", initial);

          const startedAt = Date.now();

          while (
            !closed &&
            !request.signal.aborted &&
            Date.now() - startedAt < STREAM_DURATION
          ) {
            await wait(POLL_INTERVAL);

            if (closed || request.signal.aborted) break;

            const now = Date.now();

            if (now - lastHeartbeat >= HEARTBEAT_INTERVAL) {
              send("heartbeat", {
                timestamp: new Date().toISOString(),
              });

              lastHeartbeat = now;
            }

            const tracking = await getPublicTokenTracking({
              clinicSlug,
              trackingCode,
            });

            if (!tracking) {
              send("tracking-error", {
                message: "Token tracking is no longer available.",
              });
              break;
            }

            const snapshot = JSON.stringify(tracking);

            if (snapshot !== lastSnapshot) {
              lastSnapshot = snapshot;
              send("tracking", tracking);
            }
          }
        } catch (error) {
          if (!request.signal.aborted) {
            send("tracking-error", {
              message: "Live tracking connection interrupted.",
            });
          }
        } finally {
          request.signal.removeEventListener("abort", onAbort);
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
    console.error("Public tracking stream error:", error.message);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to start live tracking.",
      },
      { status: 500 },
    );
  }
}