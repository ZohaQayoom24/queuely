import "server-only";
import { z } from "zod";

const envSchema = z.object({
  QUEUELY_DB_HOST: z.string().min(1),
  QUEUELY_DB_PORT: z.coerce.number().int().positive().default(3306),
  QUEUELY_DB_NAME: z.string().min(1),
  QUEUELY_DB_USER: z.string().min(1),
  QUEUELY_DB_PASSWORD: z.string().default(""),

  QUEUELY_RATE_LIMIT_SECRET: z.string().min(32),

  QUEUELY_APP_URL: z.string().url().default("http://localhost:3000"),

  QUEUELY_SMTP_HOST: z.string().default("smtp.gmail.com"),
  QUEUELY_SMTP_PORT: z.coerce.number().int().positive().default(465),

  QUEUELY_SMTP_SECURE: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),

  QUEUELY_SMTP_USER: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().email().optional(),
  ),

  QUEUELY_SMTP_PASSWORD: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),

  SHIFT_CODE_PEPPER: z
    .string()
    .min(32, "SHIFT_CODE_PEPPER must be at least 32 characters.")
    .refine(
      (value) =>
        !/^(changeme|placeholder|your[-_]?secret|test|dev|secret)$/i.test(
          value,
        ),
      "SHIFT_CODE_PEPPER must not be a placeholder value.",
    ),

  CRON_SECRET: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .min(16, "CRON_SECRET must be at least 16 characters.")
      .refine(
        (value) =>
          !/^(changeme|placeholder|your[-_]?secret|test|dev|secret)$/i.test(
            value,
          ),
        "CRON_SECRET must not be a placeholder value.",
      )
      .optional(),
  ),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    "Invalid environment configuration:",
    parsedEnv.error.flatten().fieldErrors,
  );

  throw new Error("Queuely environment configuration is invalid.");
}

export const env = parsedEnv.data;
