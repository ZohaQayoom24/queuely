import "server-only";

import nodemailer from "nodemailer";
import { env } from "@/lib/env";

let transporter = null;

export function getMailTransporter() {
  if (!env.QUEUELY_SMTP_USER || !env.QUEUELY_SMTP_PASSWORD) {
    throw new Error("SMTP email credentials are not configured.");
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.QUEUELY_SMTP_HOST,
      port: env.QUEUELY_SMTP_PORT,
      secure: env.QUEUELY_SMTP_SECURE,

      auth: {
        user: env.QUEUELY_SMTP_USER,
        pass: env.QUEUELY_SMTP_PASSWORD,
      },

      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }

  return transporter;
}

export async function verifyMailConnection() {
  const mailer = getMailTransporter();

  await mailer.verify();

  return true;
}
