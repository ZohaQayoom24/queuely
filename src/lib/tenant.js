import "server-only";

import { requireUser, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";

export async function requireClinicAccess() {
  const user = await requireUser();

  const allowedRoles = [ROLES.CLINIC_OWNER, ROLES.RECEPTIONIST];

  if (!allowedRoles.includes(user.role)) {
    throw new AuthorizationError("Clinic access is not permitted.", 403);
  }

  if (!user.clinicId) {
    throw new AuthorizationError("No clinic is assigned to this account.", 403);
  }

  return {
    userId: user.id,
    clinicId: user.clinicId,
    role: user.role,
  };
}
