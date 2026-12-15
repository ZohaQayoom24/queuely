import "server-only";
import { z } from "zod";

const serviceFields = {
  name: z
    .string()
    .trim()
    .min(2, "Service name must be at least 2 characters.")
    .max(100, "Service name cannot exceed 100 characters."),

  description: z
    .string()
    .trim()
    .max(500, "Description cannot exceed 500 characters.")
    .optional()
    .transform((value) => value || null),

  consultationFee: z
    .number()
    .finite()
    .min(0, "Fee cannot be negative.")
    .max(99999999.99, "Fee is too large.")
    .refine(
      (value) => Math.round(value * 100) === value * 100,
      "Fee can have at most 2 decimal places.",
    ),

  durationMinutes: z
    .number()
    .int()
    .min(1, "Duration must be at least 1 minute.")
    .max(480, "Duration cannot exceed 480 minutes."),
};

export const createServiceSchema = z.object(serviceFields).strict();

export const updateServiceSchema = z
  .object({
    ...serviceFields,
    isActive: z.boolean(),
  })
  .strict();
