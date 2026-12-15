import { z } from "zod";

export const updateSuperAdminProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must contain at least 2 characters.")
      .max(120, "Name cannot exceed 120 characters."),

    phoneNumber: z
      .string()
      .trim()
      .max(20, "Phone number cannot exceed 20 characters.")
      .optional()
      .or(z.literal("")),
  })
  .strict();

export const requestEmailChangeSchema = z
  .object({
    newEmail: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(254),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: z
      .string()
      .min(12, "New password must contain at least 12 characters.")
      .max(128, "New password is too long."),
  })
  .strict();
