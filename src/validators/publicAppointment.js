import { z } from "zod";

export const publicAppointmentSchema = z
  .object({
    patientName: z.string().trim().min(2).max(120),

    patientPhone: z.string().trim().min(7).max(30),

    patientEmail: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase())
      .optional()
      .or(z.literal("")),

    serviceId: z.coerce.number().int().positive(),

    consultationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),

    consultationTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),

    idempotencyKey: z.string().uuid(),
  })
  .strict();
