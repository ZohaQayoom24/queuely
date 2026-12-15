import "server-only";

import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";

const MODULE_COLUMNS = Object.freeze({
  overview: "overview",
  appointments: "appointments",
  live_queue: "live_queue",
  services_management: "services_management",
  reports_analytics: "reports_analytics",
  clinic_settings: "clinic_settings",
});

export async function requireClinicModule(moduleName) {
  const user = await requireRole([ROLES.CLINIC_OWNER, ROLES.RECEPTIONIST]);

  if (user.role === ROLES.CLINIC_OWNER) return user;

  const column = MODULE_COLUMNS[moduleName];

  if (!column || !user.clinicId) {
    throw new AuthorizationError("Access denied.", 403);
  }

  const [rows] = await pool.execute(
    `SELECT ${column} AS allowed
     FROM receptionist_module_permissions
     WHERE user_id = ?
       AND clinic_id = ?
     LIMIT 1`,
    [user.id, user.clinicId],
  );

  if (!rows.length || Number(rows[0].allowed) !== 1) {
    throw new AuthorizationError(
      "Your account does not have permission to access this module.",
      403,
    );
  }

  return user;
}
