import { NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { getPublicTokenTracking } from "@/services/publicTrackingService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POLL_INTERVAL = 5000;
const STREAM_DURATION = 55000;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function GET(request) {
  const url = new URL(request.url);

  const clinicSlug = url.searchParams.get("clinic");
  const tokenNumber = Number(url.searchParams.get("token"));
  const phoneLastFour = url.searchParams.get("last4");

  try {
    const rateLimit = await checkRateLimit({
      identifier: `public-track-stream:${getClientIp(request)}`,
      limit: 12,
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

    // Verify before opening a long-lived connection.
    const initial = await getPublicTokenTracking({
      clinicSlug,
      tokenNumber,
      phoneLastFour,
    });

    if (!initial) {
      return NextResponse.json(
        { success: false, message: "Token not found or not confirmed." },
        { status: 404 },
      );
    }

    const encoder = new TextEncoder();

    let closed = false;
    let lastSnapshot = JSON.stringify(initial);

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
            // Connection already closed.
          }
        };

        const onAbort = () => close();

        request.signal.addEventListener("abort", onAbort, { once: true });

        try {
          controller.enqueue(encoder.encode("retry: 3000\n\n"));
          send("tracking", initial);

          const startedAt = Date.now();

          while (
            !closed &&
            !request.signal.aborted &&
            Date.now() - startedAt < STREAM_DURATION
          ) {
            await wait(POLL_INTERVAL);

            if (closed || request.signal.aborted) break;

            const tracking = await getPublicTokenTracking({
              clinicSlug,
              tokenNumber,
              phoneLastFour,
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
        } catch {
          send("tracking-error", {
            message: "Live tracking connection interrupted.",
          });
        } finally {
          request.signal.removeEventListener("abort", onAbort);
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
    console.error("Public tracking stream error:", error.message);

    return NextResponse.json(
      { success: false, message: "Unable to start live tracking." },
      { status: 500 },
    );
  }
}