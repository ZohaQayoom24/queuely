import "server-only";

import pool from "@/lib/db";
import { ROLES } from "@/constants/roles";
import { requireRole } from "@/lib/authorization";

export async function getSuperAdminArchivedClinics() {
  await requireRole([ROLES.SUPER_ADMIN]);

  const [rows] = await pool.execute(`
    SELECT
      c.id,
      c.clinic_name AS clinicName,
      c.doctor_name AS doctorName,
      c.phone,
      c.email,
      c.address,
      c.is_active AS isActive,
      c.activated_at AS activatedAt,
      c.archived_at AS archivedAt,
      c.created_at AS createdAt,
      s.status AS subscriptionStatus,
      s.billing_cycle AS billingCycle,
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
    WHERE c.archived_at IS NOT NULL
    ORDER BY c.archived_at DESC, c.id DESC
  `);

  return rows;
}
