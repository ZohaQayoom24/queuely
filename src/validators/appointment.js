import "server-only";
import { z } from "zod";

const validDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

const dateSchema = z.string().refine(validDate, "Invalid consultation date.");

const timeSchema = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Invalid consultation time.");

const emailSchema = z
  .union([z.string().trim().email().max(254), z.literal("")])
  .optional()
  .transform((value) => value?.toLowerCase() || null);

const serviceIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,19}$/, "Please select a valid service.");

export const createAppointmentSchema = z
  .object({
    patientName: z.string().trim().min(2).max(120),
    patientPhone: z.string().trim().min(7).max(30),
    patientEmail: emailSchema,
    serviceId: serviceIdSchema,
    consultationDate: dateSchema,
    consultationTime: timeSchema,
    idempotencyKey: z
      .string()
      .regex(/^[a-f0-9-]{36}$/i, "Invalid submission reference."),
  })
  .strict();

export const updateAppointmentSchema = z
  .object({
    patientName: z.string().trim().min(2).max(120),
    patientPhone: z.string().trim().min(7).max(30),
    patientEmail: emailSchema,
    serviceId: serviceIdSchema,
    consultationDate: dateSchema,
    consultationTime: timeSchema,
    showInReception: z.boolean(),
  })
  .strict();
