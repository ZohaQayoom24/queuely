import "server-only";

import { env } from "@/lib/env";
import { getMailTransporter } from "@/lib/mailer";
import { getPlatformSettings } from "@/services/platformSettingsService";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });
}

export async function sendEmail({
  to,
  subject,
  text,
  html,
  fromName = "Queuely",
}) {
  if (!to || typeof to !== "string") {
    throw new Error("A valid recipient email is required.");
  }

  if (!subject || typeof subject !== "string") {
    throw new Error("Email subject is required.");
  }

  if (!text && !html) {
    throw new Error("Email content is required.");
  }

  const transporter = getMailTransporter();

  const result = await transporter.sendMail({
    from: {
      name: fromName.trim() || "Queuely",
      address: env.QUEUELY_SMTP_USER,
    },
    to,
    subject,
    text,
    html,
  });

  return {
    messageId: result.messageId,
    accepted: result.accepted,
  };
}

export async function sendOwnerInvitationEmail({ to, ownerName, setupToken }) {
  if (typeof setupToken !== "string" || !/^[a-f0-9]{64}$/i.test(setupToken)) {
    throw new Error("Invalid owner invitation token.");
  }

  if (typeof ownerName !== "string" || !ownerName.trim()) {
    throw new Error("Owner name is required.");
  }

  const settings = await getPlatformSettings();

  const platformName = settings.platform_name?.trim() || "Queuely";

  const setupUrl = new URL("/setup-password", env.QUEUELY_APP_URL);

  // Keep the sensitive token in the URL fragment.
  setupUrl.hash = new URLSearchParams({
    token: setupToken,
  }).toString();

  const safeName = escapeHtml(ownerName.trim());
  const safePlatformName = escapeHtml(platformName);
  const safeSetupUrl = escapeHtml(setupUrl.toString());

  const text = `
Welcome to ${platformName}!

Hello ${ownerName.trim()},

Your clinic Owner account has been created.

Set up your password using the secure link below:

${setupUrl.toString()}

This link expires in 30 minutes and can only be used once.

If you did not expect this invitation, please ignore this email.

${platformName}
Skip the queue, not the doctor.
  `.trim();

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:30px;background:#f1f5f9;font-family:Arial,sans-serif;">
        <div style="max-width:520px;margin:auto;background:#ffffff;border-radius:12px;padding:32px;">
          <h1 style="color:#2563eb;margin-top:0;">${safePlatformName}</h1>

          <h2 style="color:#0f172a;">Welcome to ${safePlatformName}!</h2>

          <p style="color:#334155;">
            Hello ${safeName},
          </p>

          <p style="color:#334155;line-height:1.6;">
            Your clinic Owner account has been created successfully.
            Set up your password to activate your account.
          </p>

          <div style="margin:30px 0;">
            <a
              href="${safeSetupUrl}"
              style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:14px 24px;border-radius:8px;font-weight:bold;"
            >
              Set Up Password
            </a>
          </div>

          <p style="color:#64748b;font-size:13px;line-height:1.6;">
            This secure link expires in 30 minutes and can only be used once.
          </p>

          <p style="color:#64748b;font-size:13px;">
            If you did not expect this invitation, please ignore this email.
          </p>

          <hr style="border:none;border-top:1px solid #e2e8f0;margin:25px 0;">

          <p style="color:#64748b;font-size:12px;">
            ${safePlatformName} — Skip the queue, not the doctor.
          </p>
        </div>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    subject: `Welcome to ${platformName} - Set Up Your Account`,
    text,
    html,
    fromName: platformName,
  });
}
