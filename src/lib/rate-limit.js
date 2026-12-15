import "server-only";

import { createHmac } from "node:crypto";
import pool from "@/lib/db";
import { env } from "@/lib/env";

function hashRateKey(identifier) {
  return createHmac("sha256", env.QUEUELY_RATE_LIMIT_SECRET)
    .update(identifier)
    .digest("hex");
}

export async function checkRateLimit({ identifier, limit, windowSeconds }) {
  if (
    typeof identifier !== "string" ||
    !identifier ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    !Number.isInteger(windowSeconds) ||
    windowSeconds < 1
  ) {
    throw new Error("Invalid rate limit configuration.");
  }

  const keyHash = hashRateKey(identifier);

  await pool.execute(
    `INSERT INTO rate_limits (
      rate_key_hash,
      window_started_at,
      request_count,
      expires_at
    )
    VALUES (?, NOW(), 1, DATE_ADD(NOW(), INTERVAL ? SECOND))
    ON DUPLICATE KEY UPDATE
      request_count = IF(
        expires_at <= NOW(),
        1,
        request_count + 1
      ),
      window_started_at = IF(
        expires_at <= NOW(),
        NOW(),
        window_started_at
      ),
      expires_at = IF(
        expires_at <= NOW(),
        DATE_ADD(NOW(), INTERVAL ? SECOND),
        expires_at
      )`,
    [keyHash, windowSeconds, windowSeconds],
  );

  const [rows] = await pool.execute(
    `SELECT request_count
     FROM rate_limits
     WHERE rate_key_hash = ?
     LIMIT 1`,
    [keyHash],
  );

  const currentCount = rows[0].request_count;

  return {
    allowed: currentCount <= limit,
    remaining: Math.max(0, limit - currentCount),
  };
}
