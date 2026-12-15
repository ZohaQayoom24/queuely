import "server-only";

import pool from "@/lib/db";
import { createPasswordSetupToken } from "@/services/passwordSetupService";
import { sendOwnerInvitationEmail } from "@/services/emailService";

export async function inviteClinicOwner({ userId, ownerName, ownerEmail }) {
  if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) {
    throw new Error("Invalid Owner user ID.");
  }

  if (typeof ownerName !== "string" || !ownerName.trim()) {
    throw new Error("Valid Owner name is required.");
  }

  if (
    typeof ownerEmail !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())
  ) {
    throw new Error("Valid Owner email is required.");
  }

  const setupToken = await createPasswordSetupToken(Number(userId));

  const emailResult = await sendOwnerInvitationEmail({
    to: ownerEmail.trim().toLowerCase(),
    ownerName: ownerName.trim(),
    setupToken,
  });

  return {
    success: true,
    message: "Owner invitation email sent successfully.",
    messageId: emailResult.messageId,
  };
}

export async function resendClinicOwnerInvitation({ clinicId }) {
  if (!Number.isSafeInteger(Number(clinicId)) || Number(clinicId) <= 0) {
    throw new Error("Invalid clinic ID.");
  }

  const [owners] = await pool.execute(
    `SELECT id, name, email
     FROM users
     WHERE clinic_id = ?
       AND role = 'owner'
       AND is_active = 0
     ORDER BY id DESC
     LIMIT 1`,
    [Number(clinicId)],
  );

  if (owners.length === 0) {
    throw new Error("Inactive Owner account was not found for this clinic.");
  }

  const owner = owners[0];

  return inviteClinicOwner({
    userId: Number(owner.id),
    ownerName: owner.name,
    ownerEmail: owner.email,
  });
}
