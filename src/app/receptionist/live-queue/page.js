import pool from "@/lib/db";
import ClinicOwnerShell from "@/components/clinic-owner/ClinicOwnerShell";
import LiveQueueClient from "@/components/clinic-owner/LiveQueueClient";
import { requireRole } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Live Queue",
};

export default async function LiveQueuePage() {
  const user = await requireRole([ROLES.CLINIC_OWNER, ROLES.RECEPTIONIST]);

  const clinicId = user.clinicId;

  const [clinicRows] = await pool.execute(
    `SELECT clinic_name, doctor_name
     FROM clinics
     WHERE id = ?
       AND is_active = 1
       AND archived_at IS NULL
     LIMIT 1`,
    [clinicId],
  );

  const clinic = clinicRows[0];

  if (!clinic) {
    throw new Error("Clinic not found.");
  }

  return (
    <ClinicOwnerShell
      user={user}
      clinic={{
        name: clinic.clinic_name,
        doctorName: clinic.doctor_name || "",
      }}
      isReceptionist={user.role === ROLES.RECEPTIONIST}
    >
      <LiveQueueClient />
    </ClinicOwnerShell>
  );
}
