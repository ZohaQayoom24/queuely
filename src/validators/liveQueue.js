import { z } from "zod";

const tokenIdSchema = z.string().regex(/^[1-9]\d{0,19}$/, "Invalid token ID.");

export const liveQueueActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("call_next"),
    })
    .strict(),

  z
    .object({
      action: z.literal("recall"),
      tokenId: tokenIdSchema,
    })
    .strict(),

  z
    .object({
      action: z.literal("start"),
      tokenId: tokenIdSchema,
    })
    .strict(),

  z
    .object({
      action: z.literal("complete"),
      tokenId: tokenIdSchema,
    })
    .strict(),

  z
    .object({
      action: z.literal("no_show"),
      tokenId: tokenIdSchema,
    })
    .strict(),

  z
    .object({
      action: z.literal("priority"),
      tokenId: tokenIdSchema,
      priorityLevel: z.number().int().min(0).max(2),
    })
    .strict(),

  z
    .object({
      action: z.literal("pause"),
      paused: z.boolean(),
    })
    .strict(),
]);
