import "server-only";

import pool from "@/lib/db";
import { ROLES } from "@/constants/roles";
import { requireRole } from "@/lib/authorization";

export async function getSuperAdminDashboardStats() {
  await requireRole([ROLES.SUPER_ADMIN]);

  const [rows] = await pool.execute(`
    SELECT
      (SELECT COUNT(*)
       FROM clinics) AS totalClinics,

      (SELECT COUNT(*)
       FROM clinics
       WHERE is_active = 1) AS activeClinics,

      (SELECT COUNT(*)
       FROM subscriptions s
       WHERE s.status = 'trial'
       AND NOT EXISTS (
         SELECT 1
         FROM subscriptions newer
         WHERE newer.clinic_id = s.clinic_id
         AND (
           newer.created_at > s.created_at
           OR (
             newer.created_at = s.created_at
             AND newer.id > s.id
           )
         )
       )) AS freeTrials,

      (SELECT COUNT(*)
       FROM subscriptions s
       WHERE s.status = 'expired'
       AND NOT EXISTS (
         SELECT 1
         FROM subscriptions newer
         WHERE newer.clinic_id = s.clinic_id
         AND (
           newer.created_at > s.created_at
           OR (
             newer.created_at = s.created_at
             AND newer.id > s.id
           )
         )
       )) AS expiredClinics
  `);

  const stats = rows[0];

  return {
    totalClinics: Number(stats.totalClinics),
    activeClinics: Number(stats.activeClinics),
    freeTrials: Number(stats.freeTrials),
    expiredClinics: Number(stats.expiredClinics),
  };
}



export async function getSuperAdminDashboardActivity() {
  await requireRole([ROLES.SUPER_ADMIN]);

  const [rows] = await pool.execute(`
    SELECT
      al.id,
      al.action AS eventType,
      DATE_FORMAT(al.created_at, '%d %b %Y, %h:%i %p') AS createdAt,
      c.clinic_name AS clinicName,
      u.name AS userName
    FROM audit_logs al
    LEFT JOIN clinics c
      ON c.id = al.clinic_id
    LEFT JOIN users u
      ON u.id = al.actor_user_id
    ORDER BY al.created_at DESC, al.id DESC
    LIMIT 8
  `);

  return rows;
}

export async function getSuperAdminSubscriptions() {
  await requireRole([ROLES.SUPER_ADMIN]);

  const [rows] = await pool.execute(`
    SELECT
      s.id,
      s.clinic_id,
      c.clinic_name AS clinicName,
      s.plan_id,
      sp.plan_name AS planName,
      s.status,
      s.billing_cycle AS billingCycle,
      s.amount,
      s.currency,
      s.start_date AS startDate,
      s.end_date AS endDate,
      s.created_at AS createdAt
    FROM subscriptions s
    INNER JOIN clinics c
      ON c.id = s.clinic_id
    INNER JOIN subscription_plans sp
      ON sp.id = s.plan_id
    ORDER BY s.created_at DESC, s.id DESC
  `);

  return rows;
}


export async function getSuperAdminAuditLogs({
  page = 1,
  search = "",
  action = "",
  from = "",
  to = "",
} = {}) {
  await requireRole([ROLES.SUPER_ADMIN]);

  const pageSize = 15;

  const currentPage = Math.max(
    1,
    Math.min(1000000, Math.floor(Number(page) || 1)),
  );

  const offset = (currentPage - 1) * pageSize;

  const searchTerm = String(search).trim().slice(0, 100);
  const selectedAction = String(action).trim().slice(0, 100);

  const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  };

  const validFrom = isValidDate(from) ? from : "";
  const validTo = isValidDate(to) ? to : "";

  const conditions = [];
  const values = [];

  if (searchTerm) {
    const term = `%${searchTerm}%`;

    conditions.push(`(
      COALESCE(u.name, '') LIKE ?
      OR COALESCE(c.clinic_name, '') LIKE ?
      OR al.action LIKE ?
      OR al.entity_type LIKE ?
      OR CAST(al.entity_id AS CHAR) LIKE ?
      OR COALESCE(al.ip_address, '') LIKE ?
      OR COALESCE(CAST(al.details AS CHAR), '') LIKE ?
    )`);

    values.push(term, term, term, term, term, term, term);
  }

  if (selectedAction) {
    conditions.push("al.action = ?");
    values.push(selectedAction);
  }

  if (validFrom) {
    conditions.push("al.created_at >= ?");
    values.push(`${validFrom} 00:00:00`);
  }

  if (validTo) {
    conditions.push("al.created_at < DATE_ADD(?, INTERVAL 1 DAY)");
    values.push(`${validTo} 00:00:00`);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const [countRows] = await pool.execute(
    `
      SELECT COUNT(*) AS total
      FROM audit_logs al
      LEFT JOIN clinics c ON c.id = al.clinic_id
      LEFT JOIN users u ON u.id = al.actor_user_id
      ${whereClause}
    `,
    values,
  );

  const [logs] = await pool.execute(
    `
      SELECT
        al.id,
        al.actor_user_id AS actorUserId,
        u.name AS userName,
        al.clinic_id AS clinicId,
        c.clinic_name AS clinicName,
        al.action,
        al.entity_type AS entityType,
        al.entity_id AS entityId,
        al.details,
        al.ip_address AS ipAddress,
        DATE_FORMAT(
          al.created_at,
          '%d %b %Y, %h:%i %p'
        ) AS createdAt
      FROM audit_logs al
      LEFT JOIN clinics c ON c.id = al.clinic_id
      LEFT JOIN users u ON u.id = al.actor_user_id
      ${whereClause}
      ORDER BY al.created_at DESC, al.id DESC
      LIMIT ? OFFSET ?
    `,
    [...values, pageSize, offset],
  );

  const [actionRows] = await pool.execute(`
    SELECT DISTINCT action
    FROM audit_logs
    ORDER BY action ASC
  `);

  const total = Number(countRows[0].total);

  return {
    logs,
    total,
    actions: actionRows.map((row) => row.action),
    currentPage,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}


export async function getSuperAdminPlans() {
  await requireRole([ROLES.SUPER_ADMIN]);

  const [rows] = await pool.execute(`
    SELECT
      id,
      plan_name AS planName,
      description,
      monthly_price AS monthlyPrice,
      yearly_price AS yearlyPrice,
      is_active AS isActive,
      created_at AS createdAt,
      updated_at AS updatedAt
    FROM subscription_plans
    ORDER BY id ASC
  `);

  return rows.map((plan) => ({
    ...plan,
    id: Number(plan.id),
    monthlyPrice: Number(plan.monthlyPrice),
    yearlyPrice: Number(plan.yearlyPrice),
    isActive: Number(plan.isActive),
  }));
}


