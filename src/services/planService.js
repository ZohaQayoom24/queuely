import "server-only";

import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";

const FREE_TRIAL_PLAN_ID = "1";

function validateActor(actorUserId) {
  if (!Number.isSafeInteger(Number(actorUserId)) || Number(actorUserId) <= 0) {
    throw new Error("Invalid Super Admin ID.");
  }
}

export async function createPlan({
  planName,
  description = "",
  monthlyPrice,
  yearlyPrice,
  actorUserId,
  ipAddress = null,
}) {
  validateActor(actorUserId);

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [result] = await connection.execute(
      `
        INSERT INTO subscription_plans (
          plan_name,
          description,
          monthly_price,
          yearly_price,
          is_active
        )
        VALUES (?, ?, ?, ?, 1)
      `,
      [planName.trim(), description.trim(), monthlyPrice, yearlyPrice],
    );

    const planId = result.insertId;

    await createAuditLog({
      actorUserId,
      action: "plan_created",
      entityType: "subscription_plan",
      entityId: planId,
      details: {
        planName: planName.trim(),
        monthlyPrice,
        yearlyPrice,
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      planId,
      message: "Subscription plan created successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updatePlan({
  planId,
  planName,
  description = "",
  monthlyPrice,
  yearlyPrice,
  actorUserId,
  ipAddress = null,
}) {
  validateActor(actorUserId);

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [plans] = await connection.execute(
      `
        SELECT id, plan_name, description, monthly_price, yearly_price
        FROM subscription_plans
        WHERE id = ?
        LIMIT 1
        FOR UPDATE
      `,
      [planId],
    );

    if (plans.length === 0) {
      await connection.rollback();

      return {
        success: false,
        status: 404,
        message: "Subscription plan not found.",
      };
    }

    const previous = plans[0];

    await connection.execute(
      `
        UPDATE subscription_plans
        SET
          plan_name = ?,
          description = ?,
          monthly_price = ?,
          yearly_price = ?
        WHERE id = ?
      `,
      [planName.trim(), description.trim(), monthlyPrice, yearlyPrice, planId],
    );

    await createAuditLog({
      actorUserId,
      action: "plan_updated",
      entityType: "subscription_plan",
      entityId: Number(planId),
      details: {
        previous: {
          planName: previous.plan_name,
          description: previous.description,
          monthlyPrice: Number(previous.monthly_price),
          yearlyPrice: Number(previous.yearly_price),
        },
        updated: {
          planName: planName.trim(),
          description: description.trim(),
          monthlyPrice,
          yearlyPrice,
        },
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      message: "Subscription plan updated successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updatePlanStatus({
  planId,
  isActive,
  actorUserId,
  ipAddress = null,
}) {
  validateActor(actorUserId);

  if (String(planId) === FREE_TRIAL_PLAN_ID && !isActive) {
    return {
      success: false,
      status: 400,
      message: "The Free Trial plan cannot be deactivated.",
    };
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [plans] = await connection.execute(
      `
        SELECT id, plan_name, is_active
        FROM subscription_plans
        WHERE id = ?
        LIMIT 1
        FOR UPDATE
      `,
      [planId],
    );

    if (plans.length === 0) {
      await connection.rollback();

      return {
        success: false,
        status: 404,
        message: "Subscription plan not found.",
      };
    }

    const previousStatus = Number(plans[0].is_active);
    const newStatus = isActive ? 1 : 0;

    if (previousStatus !== newStatus) {
      await connection.execute(
        `
          UPDATE subscription_plans
          SET is_active = ?
          WHERE id = ?
        `,
        [newStatus, planId],
      );

      await createAuditLog({
        actorUserId,
        action: isActive ? "plan_activated" : "plan_deactivated",
        entityType: "subscription_plan",
        entityId: Number(planId),
        details: {
          planName: plans[0].plan_name,
          previousStatus: previousStatus ? "active" : "inactive",
          newStatus: newStatus ? "active" : "inactive",
        },
        ipAddress,
        connection,
      });
    }

    await connection.commit();

    return {
      success: true,
      message: isActive
        ? "Subscription plan activated successfully."
        : "Subscription plan deactivated successfully.",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
