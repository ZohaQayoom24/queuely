export const ROLES = Object.freeze({
  SUPER_ADMIN: "super_admin",
  CLINIC_OWNER: "owner",
  RECEPTIONIST: "receptionist",
});

export const ROLE_LABELS = Object.freeze({
  [ROLES.SUPER_ADMIN]: "Super Admin",
  [ROLES.CLINIC_OWNER]: "Clinic Owner",
  [ROLES.RECEPTIONIST]: "Receptionist",
});
