import "server-only";
import { randomBytes, createHash } from "node:crypto";

// Generate a cryptographically secure session token
export function generateSessionToken() {
  return randomBytes(32).toString("hex");
}

// Hash the session token before storing it in MySQL
export function hashSessionToken(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
    throw new Error("Invalid session token.");
  }

  return createHash("sha256").update(token).digest("hex");
}
