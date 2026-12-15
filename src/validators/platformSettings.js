import { z } from "zod";

export const updatePlatformSettingsSchema = z
  .object({
    platform_name: z.string().trim().min(1).max(255).optional(),

    platform_website: z
      .string()
      .trim()
      .max(255)
      .url()
      .refine(
        (value) => ["http:", "https:"].includes(new URL(value).protocol),
        "Only HTTP and HTTPS URLs are allowed.",
      )
      .optional(),

    support_email: z
      .string()
      .trim()
      .max(255)
      .refine(
        (value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
        "Invalid support email.",
      )
      .optional(),

    support_contact: z.string().trim().max(255).optional(),

    email_notifications_enabled: z.boolean().optional(),

    email_verification_required: z.boolean().optional(),

    max_login_attempts: z.number().int().min(3).max(10).optional(),

    account_lock_duration_hours: z.number().int().min(1).max(168).optional(),

    session_idle_timeout_minutes: z.number().int().min(5).max(480).optional(),

    default_currency: z.literal("PKR").optional(),

    timezone: z.literal("Asia/Karachi").optional(),

    date_format: z.literal("DD MMM YYYY").optional(),

    maintenance_mode: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one setting must be provided.",
  );
