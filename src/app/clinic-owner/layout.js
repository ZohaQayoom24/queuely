import { redirect } from "next/navigation";

import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import ClinicOwnerShell from "@/components/clinic-owner/ClinicOwnerShell";

export const dynamic = "force-dynamic";

export default async function ClinicOwnerLayout({ children }) {
  let user;

  try {
    user = await requireRole([ROLES.CLINIC_OWNER]);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      if (error.status === 401) redirect("/login");
      if (error.status === 403) redirect("/");
    }

    throw error;
  }

  if (!user.clinicId) {
    redirect("/");
  }

  const [clinics] = await pool.execute(
    `SELECT clinic_name, doctor_name, slug
     FROM clinics
     WHERE id = ?
       AND is_active = 1
       AND archived_at IS NULL
     LIMIT 1`,
    [user.clinicId],
  );

  if (clinics.length === 0) {
    redirect("/");
  }

  const clinic = {
    name: clinics[0].clinic_name,
    doctorName: clinics[0].doctor_name,
    slug: clinics[0].slug,
  };

  return (
    <ClinicOwnerShell user={user} clinic={clinic}>
      {children}
    </ClinicOwnerShell>
  );
}
