import "server-only";

import crypto from "node:crypto";
import pool from "@/lib/db";
import { sendEmail } from "@/services/emailService";

export async function updateSuperAdminProfile({ userId, name, phoneNumber }) {
  const [result] = await pool.execute(
    `UPDATE users
     SET name = ?, phone_number = ?
     WHERE id = ?
       AND role = 'super_admin'
       AND is_active = 1`,
    [name, phoneNumber || null, userId],
  );

  if (result.affectedRows !== 1) {
    throw new Error("Profile could not be updated.");
  }

  return { success: true };
}

export async function requestSuperAdminEmailChange({
  userId,
  currentEmail,
  newEmail,
  verificationUrl,
}) {
  const normalizedEmail = newEmail.trim().toLowerCase();

  if (normalizedEmail === currentEmail.toLowerCase()) {
    throw new Error("This is already your current email address.");
  }

  const [existing] = await pool.execute(
    "SELECT id FROM users WHERE email = ? LIMIT 1",
    [normalizedEmail],
  );

  if (existing.length > 0) {
    throw new Error("This email address is already in use.");
  }

  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    await connection.execute(
      `DELETE FROM user_email_verifications
       WHERE user_id = ?`,
      [userId],
    );

    await connection.execute(
      `INSERT INTO user_email_verifications
       (user_id, new_email, token_hash, expires_at)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`,
      [userId, normalizedEmail, tokenHash],
    );

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const verificationLink = `${verificationUrl}#token=${encodeURIComponent(token)}`;

  try {
    await sendEmail({
      to: normalizedEmail,
      subject: "Verify your new Queuely email address",
      text:
        `You requested to change your Queuely email address.\n\n` +
        `Open this link to verify your new email:\n${verificationLink}\n\n` +
        `This link expires in 30 minutes. If you did not request this change, ignore this email.`,
      html: `
        <p>You requested to change your Queuely email address.</p>
        <p>
          <a href="${verificationLink}">Verify your new email address</a>
        </p>
        <p>This link expires in 30 minutes.</p>
        <p>If you did not request this change, ignore this email.</p>
      `,
    });
  } catch (error) {
    await pool.execute(
      `DELETE FROM user_email_verifications
       WHERE user_id = ? AND token_hash = ?`,
      [userId, tokenHash],
    );

    throw error;
  }

  return { success: true };
}
