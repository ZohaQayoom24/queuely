import "server-only";

import pool from "@/lib/db";
import { ROLES } from "@/constants/roles";
import { requireRole } from "@/lib/authorization";

export async function getSuperAdminClinicDetails(clinicId) {
  await requireRole([ROLES.SUPER_ADMIN]);

  const [rows] = await pool.execute(
    `
      SELECT
        c.id,
        c.slug,
        c.clinic_name AS clinicName,
        c.doctor_name AS doctorName,
        c.phone,
        c.email,
        c.address,
        c.is_active AS isActive,
        c.activated_at AS activatedAt,
        c.created_at AS createdAt,

        (
          SELECT u.name
          FROM users u
          WHERE u.clinic_id = c.id
            AND u.role = 'owner'
          ORDER BY u.id DESC
          LIMIT 1
        ) AS ownerName,

        (
          SELECT u.email
          FROM users u
          WHERE u.clinic_id = c.id
            AND u.role = 'owner'
          ORDER BY u.id DESC
          LIMIT 1
        ) AS ownerEmail,

        s.status AS subscriptionStatus,
        s.billing_cycle AS billingCycle,
        s.amount AS subscriptionAmount,
        s.currency,
        s.start_date AS subscriptionStartDate,
        s.end_date AS subscriptionEndDate

      FROM clinics c

      LEFT JOIN subscriptions s
        ON s.clinic_id = c.id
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
        )

      WHERE c.id = ?
      LIMIT 1
    `,
    [clinicId],
  );

  return rows[0] || null;
}
