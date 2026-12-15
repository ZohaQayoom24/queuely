import pool from "@/lib/db";
import ClinicOwnerShell from "@/components/clinic-owner/ClinicOwnerShell";
import { requireReceptionistPermission } from "@/lib/authorization";
import AppointmentsClient from "@/components/clinic-owner/AppointmentsClient";

export const dynamic = "force-dynamic";

export default async function ReceptionistAppointmentsPage() {
  const user = await requireReceptionistPermission("appointments");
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
      isReceptionist
    >
      <AppointmentsClient role={user.role} />
    </ClinicOwnerShell>
  );
}
