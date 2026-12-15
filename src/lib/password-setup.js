import "server-only";

import { randomBytes, createHash } from "node:crypto";

// Generate a cryptographically secure 256-bit token.
export function generatePasswordSetupToken() {
  return randomBytes(32).toString("hex");
}

// Store only the SHA-256 hash in the database.
export function hashPasswordSetupToken(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
    throw new Error("Invalid password setup token.");
  }

  return createHash("sha256").update(token).digest("hex");
}

// Password setup link validity: 30 minutes.
export const PASSWORD_SETUP_TOKEN_DURATION_MINUTES = 30;
