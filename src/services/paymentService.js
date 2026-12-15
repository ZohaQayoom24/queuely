import "server-only";

import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";

function validateActor(actorUserId) {
  if (!Number.isSafeInteger(actorUserId) || actorUserId <= 0) {
    throw new Error("Invalid Super Admin ID.");
  }
}

export async function createSubscriptionPayment({
  clinicId,
  subscriptionId,
  amount,
  paymentMethod,
  transactionReference = null,
  notes = null,
  recordedBy,
  ipAddress = null,
}) {
  validateActor(recordedBy);

  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    // Verify that the subscription belongs to the selected clinic.
    const [subscriptions] = await connection.execute(
      `SELECT id
       FROM subscriptions
       WHERE id = ?
         AND clinic_id = ?
       LIMIT 1
       FOR UPDATE`,
      [subscriptionId, clinicId],
    );

    if (subscriptions.length === 0) {
      throw new Error(
        "The selected subscription does not belong to this clinic.",
      );
    }

    // Record the received subscription payment.
    const [paymentResult] = await connection.execute(
      `INSERT INTO payments (
        clinic_id,
        subscription_id,
        amount,
        payment_method,
        transaction_reference,
        payment_date,
        recorded_by,
        notes
      )
      VALUES (?, ?, ?, ?, ?, NOW(), ?, ?)`,
      [
        clinicId,
        subscriptionId,
        amount,
        paymentMethod,
        transactionReference,
        recordedBy,
        notes,
      ],
    );

    const paymentId = paymentResult.insertId;

    // Record the action in the same transaction.
    await createAuditLog({
      actorUserId: recordedBy,
      clinicId: Number(clinicId),
      action: "subscription_payment_recorded",
      entityType: "subscription_payment",
      entityId: paymentId,
      details: {
        subscriptionId: Number(subscriptionId),
        amount,
        paymentMethod,
        transactionReference,
      },
      ipAddress,
      connection,
    });

    await connection.commit();
    transactionStarted = false;

    return {
      success: true,
      paymentId,
      message: "Subscription payment recorded successfully.",
    };
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Payment rollback failed.", rollbackError);
      }
    }

    throw error;
  } finally {
    connection.release();
  }
}

export async function getSuperAdminPayments() {
  const [rows] = await pool.execute(`
    SELECT
      p.id,
      p.clinic_id AS clinicId,
      c.clinic_name AS clinicName,
      p.subscription_id AS subscriptionId,
      sp.plan_name AS planName,
      p.amount,
      p.payment_method AS paymentMethod,
      p.transaction_reference AS transactionReference,
      p.payment_date AS paymentDate,
      p.recorded_by AS recordedById,
      u.name AS recordedBy,
      p.notes,
      p.created_at AS createdAt
    FROM payments p
    INNER JOIN clinics c
      ON c.id = p.clinic_id
    INNER JOIN subscriptions s
      ON s.id = p.subscription_id
      AND s.clinic_id = p.clinic_id
    INNER JOIN subscription_plans sp
      ON sp.id = s.plan_id
    LEFT JOIN users u
      ON u.id = p.recorded_by
    ORDER BY p.payment_date DESC, p.id DESC
  `);

  return rows.map((payment) => ({
    ...payment,
    id: Number(payment.id),
    clinicId: Number(payment.clinicId),
    subscriptionId: Number(payment.subscriptionId),
    amount: Number(payment.amount),
    recordedById:
      payment.recordedById === null ? null : Number(payment.recordedById),
  }));
}
