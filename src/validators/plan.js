import "server-only";
import { z } from "zod";

const planIdSchema = z
  .union([
    z.number().int().positive(),
    z.string().regex(/^[1-9]\d*$/, "Invalid plan ID."),
  ])
  .transform(String);

const priceSchema = z
  .union([
    z.number().finite(),
    z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, "Invalid price."),
  ])
  .transform(Number)
  .refine(
    (value) =>
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 999999999.99 &&
      Number(value.toFixed(2)) === value,
    "Price must be between 0 and 999999999.99 with up to 2 decimal places.",
  );

export const createPlanSchema = z
  .object({
    planName: z.string().trim().min(2, "Plan name is required.").max(80),

    description: z
      .string()
      .trim()
      .max(500, "Description is too long.")
      .optional()
      .transform((value) => value || ""),

    monthlyPrice: priceSchema,

    yearlyPrice: priceSchema,
  })
  .strict();

export const updatePlanSchema = z
  .object({
    planId: planIdSchema,
    planName: z.string().trim().min(2, "Plan name is required.").max(80),

    description: z
      .string()
      .trim()
      .max(500, "Description is too long.")
      .optional()
      .transform((value) => value || ""),

    monthlyPrice: priceSchema,

    yearlyPrice: priceSchema,
  })
  .strict();

export const updatePlanStatusSchema = z
  .object({
    planId: planIdSchema,
    isActive: z.boolean(),
  })
  .strict();
