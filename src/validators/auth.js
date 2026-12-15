import "server-only";
import { z } from "zod";

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(254)
      .transform((value) => value.toLowerCase()),

    password: z.string().max(1024).optional(),

    shiftCode: z
      .string()
      .regex(/^\d{6}$/, "Shift code must be 6 digits.")
      .optional(),
  })
  .strict();
