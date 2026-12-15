import "server-only";

import { z } from "zod";

export const passwordSetupSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/i, "Invalid setup link."),
    password: z
      .string()
      .min(12, "Password must be at least 12 characters.")
      .max(1024, "Password is too long.")
      .refine(
        (value) => Buffer.byteLength(value, "utf8") <= 1024,
        "Password is too long.",
      ),
  })
  .strict();
