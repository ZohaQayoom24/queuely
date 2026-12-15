import "server-only";
import { z } from "zod";

const positiveIdSchema = z
  .union([
    z.number().int().positive(),
    z.string().regex(/^[1-9]\d*$/, "Invalid ID."),
  ])
  .transform(String);

const amountSchema = z
  .union([
    z.number().finite(),
    z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, "Invalid amount."),
  ])
  .transform(Number)
  .refine(
    (value) =>
      Number.isFinite(value) &&
      value > 0 &&
      value <= 999999999.99 &&
      Number(value.toFixed(2)) === value,
    "Amount must be greater than 0 and have up to 2 decimal places.",
  );

export const createPaymentSchema = z
  .object({
    clinicId: positiveIdSchema,

    subscriptionId: positiveIdSchema,

    amount: amountSchema,

    paymentMethod: z.enum(["cash", "bank_transfer", "easypaisa", "jazzcash"]),

    transactionReference: z
      .string()
      .trim()
      .max(150, "Transaction reference is too long.")
      .optional()
      .transform((value) => value || null),

    notes: z
      .string()
      .trim()
      .max(255, "Notes are too long.")
      .optional()
      .transform((value) => value || null),
  })
  .strict();
