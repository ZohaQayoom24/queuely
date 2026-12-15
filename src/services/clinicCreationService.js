import "server-only";

import { randomBytes } from "node:crypto";
import pool from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { inviteClinicOwner } from "@/services/ownerInvitationService";
import { createAuditLog } from "@/lib/audit-log";

const FREE_TRIAL_PLAN_ID = 1;
const FREE_TRIAL_DAYS = 7;
const CLINIC_TIMEZONE = "Asia/Karachi";

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function createClinicSlug(clinicName) {
  const baseSlug = clinicName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");

  const suffix = randomBytes(8).toString("hex");

  return `${baseSlug || "clinic"}-${suffix}`;
}

function getTrialDates() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  const startDate = `${values.year}-${values.month}-${values.day}`;

  const date = new Date(
    Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day) + FREE_TRIAL_DAYS,
    ),
  );

  const endDate = date.toISOString().slice(0, 10);

  return { startDate, endDate };
}

export async function createClinic({
  clinicName,
  doctorName,
  phone,
  clinicEmail,
  address,
  ownerName,
  ownerEmail,
  createdBy,
  ipAddress = null,
}) {
  if (!Number.isSafeInteger(createdBy) || createdBy <= 0) {
    throw new Error("Invalid Super Admin ID.");
  }

  const cleanClinicName = clinicName?.trim();
  const cleanDoctorName = doctorName?.trim();
  const cleanPhone = phone?.trim();
  const cleanOwnerName = ownerName?.trim();

  if (!cleanClinicName || !cleanDoctorName || !cleanPhone) {
    throw new Error("Clinic name, doctor name and phone are required.");
  }

  if (!cleanOwnerName || typeof ownerEmail !== "string") {
    throw new Error("Owner name and email are required.");
  }

  const cleanOwnerEmail = normalizeEmail(ownerEmail);

  const normalizedClinicEmail =
    typeof clinicEmail === "string" && clinicEmail.trim()
      ? normalizeEmail(clinicEmail)
      : null;

  const cleanAddress =
    typeof address === "string" && address.trim() ? address.trim() : null;

  // Generate an unknown initial password for the inactive Owner.
  const randomInitialPassword = randomBytes(48).toString("base64url");
  const initialPasswordHash = await hashPassword(randomInitialPassword);

  const { startDate, endDate } = getTrialDates();

  const connection = await pool.getConnection();

  let transactionStarted = false;
  let clinicId;
  let ownerUserId;
  let clinicSlug;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    // Lock and verify the existing active Free Trial plan.
    const [plans] = await connection.execute(
      `SELECT id, monthly_price
       FROM subscription_plans
       WHERE id = ?
         AND is_active = 1
       LIMIT 1
       FOR UPDATE`,
      [FREE_TRIAL_PLAN_ID],
    );

    if (plans.length === 0) {
      throw new Error("Active Free Trial plan was not found.");
    }

    const trialPlan = plans[0];

    // Create clinic.
    clinicSlug = createClinicSlug(cleanClinicName);

    const [clinicResult] = await connection.execute(
      `INSERT INTO clinics (
    slug,
    clinic_name,
    doctor_name,
    phone,
    email,
    address,
    is_active,
    activated_at
  )
  VALUES (?, ?, ?, ?, ?, ?, 1, NOW())`,
      [
        clinicSlug,
        cleanClinicName,
        cleanDoctorName,
        cleanPhone,
        normalizedClinicEmail,
        cleanAddress,
      ],
    );

    clinicId = clinicResult.insertId;

    // Create default clinic settings.
    await connection.execute(
      `INSERT INTO clinic_settings (
        clinic_id,
        avg_time_per_patient,
        daily_online_limit,
        online_token_enabled,
        walkin_token_enabled,
        is_open,
        queue_paused,
        delay_minutes,
        timezone
      )
      VALUES (?, 10, 50, 1, 1, 1, 0, 0, ?)`,
      [clinicId, CLINIC_TIMEZONE],
    );

    // Create inactive Owner account.
    const [ownerResult] = await connection.execute(
      `INSERT INTO users (
        clinic_id,
        name,
        email,
        password_hash,
        role,
        is_active
      )
      VALUES (?, ?, ?, ?, 'owner', 0)`,
      [clinicId, cleanOwnerName, cleanOwnerEmail, initialPasswordHash],
    );

    ownerUserId = ownerResult.insertId;

    // Create seven-day Free Trial subscription.
    await connection.execute(
      `INSERT INTO subscriptions (
        clinic_id,
        plan_id,
        status,
        billing_cycle,
        amount,
        currency,
        start_date,
        end_date,
        created_by
      )
      VALUES (?, ?, 'trial', 'trial', ?, 'PKR', ?, ?, ?)`,
      [
        clinicId,
        trialPlan.id,
        trialPlan.monthly_price,
        startDate,
        endDate,
        createdBy,
      ],
    );

    await connection.commit();
    transactionStarted = false;

    // Record clinic creation in the same transaction.
    await createAuditLog({
      actorUserId: createdBy,
      clinicId,
      action: "clinic_created",
      entityType: "clinic",
      entityId: clinicId,
      details: {
        clinicName: cleanClinicName,
        doctorName: cleanDoctorName,
        ownerEmail: cleanOwnerEmail,
        trialStartDate: startDate,
        trialEndDate: endDate,
      },
      ipAddress,
      connection,
    });

    await connection.commit();
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Clinic creation rollback failed.", rollbackError);
      }
    }

    throw error;
  } finally {
    connection.release();
  }

  // Send Owner invitation only after database commit.
  let invitationSent = false;

  try {
    await inviteClinicOwner({
      userId: ownerUserId,
      ownerName: cleanOwnerName,
      ownerEmail: cleanOwnerEmail,
    });

    invitationSent = true;
  } catch {
    console.error("Owner invitation email could not be sent.", {
      clinicId,
      ownerUserId,
    });
  }

  return {
    success: true,
    clinicId,
    clinicSlug,
    ownerUserId,
    invitationSent,
    message: invitationSent
      ? "Clinic created and Owner invitation sent."
      : "Clinic created, but Owner invitation could not be sent. Resend it from the admin panel.",
  };
}
