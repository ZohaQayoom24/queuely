import "server-only";
import argon2 from "argon2";

const HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export async function hashPassword(password) {
  if (typeof password !== "string" || password.length < 12) {
    throw new Error("Password must be at least 12 characters long.");
  }

  if (Buffer.byteLength(password, "utf8") > 1024) {
    throw new Error("Password is too long.");
  }

  return argon2.hash(password, HASH_OPTIONS);
}

export async function verifyPassword(hash, password) {
  if (
    typeof hash !== "string" ||
    typeof password !== "string" ||
    Buffer.byteLength(password, "utf8") > 1024
  ) {
    return false;
  }

  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}
