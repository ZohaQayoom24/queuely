import "server-only";

import { getCurrentUser } from "@/lib/auth";
import { ROLES } from "@/constants/roles";
import pool from "@/lib/db";

export class AuthorizationError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "AuthorizationError";
    this.status = status;
  }
}

export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    throw new AuthorizationError("Authentication required.", 401);
  }

  return user;
}

export async function requireRole(allowedRoles = []) {
  const user = await requireUser();

  if (
    !Array.isArray(allowedRoles) ||
    !allowedRoles.every((role) => Object.values(ROLES).includes(role))
  ) {
    throw new Error("Invalid authorization configuration.");
  }

  if (!allowedRoles.includes(user.role)) {
    throw new AuthorizationError(
      "You do not have permission to perform this action.",
      403,
    );
  }

  return user;
}

const RECEPTIONIST_MODULES = Object.freeze([
  "overview",
  "appointments",
  "live_queue",
  "services_management",
]);

export async function requireClinicModuleAccess(modules) {
  const requested = Array.isArray(modules) ? modules : [modules];

  if (
    requested.length === 0 ||
    !requested.every((module) => RECEPTIONIST_MODULES.includes(module))
  ) {
    throw new Error("Invalid clinic module authorization configuration.");
  }

  const user = await requireUser();

  if (!user.clinicId) {
    throw new AuthorizationError("No clinic is assigned to this account.", 403);
  }

  if (user.role === ROLES.CLINIC_OWNER) {
    return {
      userId: user.id,
      clinicId: user.clinicId,
      role: user.role,
    };
  }

  if (user.role !== ROLES.RECEPTIONIST) {
    throw new AuthorizationError("Clinic access is not permitted.", 403);
  }

  const columns = requested.map((module) => `\`${module}\``).join(", ");

  const [rows] = await pool.execute(
    `SELECT ${columns}
     FROM receptionist_module_permissions
     WHERE user_id = ? AND clinic_id = ?
     LIMIT 1`,
    [user.id, user.clinicId],
  );

  const hasPermission =
    rows.length > 0 &&
    requested.some((module) => Number(rows[0][module]) === 1);

  if (!hasPermission) {
    throw new AuthorizationError("You do not have access to this module.", 403);
  }

  return {
    userId: user.id,
    clinicId: user.clinicId,
    role: user.role,
  };
}

export async function requireReceptionistPermission(module) {
  if (!RECEPTIONIST_MODULES.includes(module)) {
    throw new Error("Invalid receptionist module authorization configuration.");
  }

  const user = await requireRole([ROLES.RECEPTIONIST]);

  if (!user.clinicId) {
    throw new AuthorizationError("No clinic is assigned to this account.", 403);
  }

  const [rows] = await pool.execute(
    `SELECT \`${module}\`
     FROM receptionist_module_permissions
     WHERE user_id = ? AND clinic_id = ?
     LIMIT 1`,
    [user.id, user.clinicId],
  );

  if (!rows.length || Number(rows[0][module]) !== 1) {
    throw new AuthorizationError("You do not have access to this module.", 403);
  }

  return user;
}
