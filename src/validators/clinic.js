import "server-only";
import { z } from "zod";

export const createClinicSchema = z
  .object({
    clinicName: z.string().trim().min(2, "Clinic name is required.").max(150),

    doctorName: z.string().trim().min(2, "Doctor name is required.").max(150),

    phone: z
      .string()
      .trim()
      .min(7, "Please enter a valid phone number.")
      .max(30),

    clinicEmail: z
      .union([z.string().trim().email().max(254), z.literal("")])
      .optional()
      .transform((value) => (value ? value.toLowerCase() : undefined)),

    address: z
      .string()
      .trim()
      .max(255)
      .optional()
      .transform((value) => value || undefined),

    ownerName: z.string().trim().min(2, "Owner name is required.").max(120),

    ownerEmail: z
      .string()
      .trim()
      .email("Please enter a valid Owner email.")
      .max(254)
      .transform((value) => value.toLowerCase()),
  })
  .strict();
export const updateClinicStatusSchema = z
  .object({
    clinicId: z
      .union([
        z.number().int().positive(),
        z.string().regex(/^[1-9]\d*$/, "Invalid clinic ID."),
      ])
      .transform(String),

    isActive: z.boolean(),
  })
  .strict();

export const updateClinicSchema = z
  .object({
    clinicName: z.string().trim().min(2, "Clinic name is required.").max(150),

    doctorName: z.string().trim().min(2, "Doctor name is required.").max(150),

    phone: z
      .string()
      .trim()
      .min(7, "Please enter a valid phone number.")
      .max(30),

    clinicEmail: z
      .union([z.string().trim().email().max(254), z.literal("")])
      .optional()
      .transform((value) => (value ? value.toLowerCase() : undefined)),

    address: z
      .string()
      .trim()
      .max(255)
      .optional()
      .transform((value) => value || undefined),
  })
  .strict();  