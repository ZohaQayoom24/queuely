import { redirect } from "next/navigation";
import pool from "@/lib/db";
import { requireRole } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import ClinicOwnerShell from "@/components/clinic-owner/ClinicOwnerShell";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Profile | Queuely",
};

export default async function ReceptionistProfilePage() {
  const user = await requireRole([ROLES.RECEPTIONIST]);

  if (!user?.clinicId) redirect("/login");

  const [clinics] = await pool.execute(
    `SELECT clinic_name, doctor_name
     FROM clinics
     WHERE id = ? AND is_active = 1
     LIMIT 1`,
    [user.clinicId],
  );

  const clinic = clinics[0];

  if (!clinic) redirect("/login");

  return (
    <ClinicOwnerShell user={user} clinic={clinic} isReceptionist>
      <div className="space-y-6">
        <div>
          <p className="text-sm font-medium text-blue-600">Account</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            My Profile
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Your shared clinic receptionist account details.
          </p>
        </div>

        <section className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Name
              </p>
              <p className="mt-1 font-medium text-slate-900">
                {user.name || "Receptionist"}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Registered email
              </p>
              <p className="mt-1 break-all font-medium text-slate-900">
                {user.email}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Role
              </p>
              <p className="mt-1 font-medium text-slate-900">Receptionist</p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Clinic
              </p>
              <p className="mt-1 font-medium text-slate-900">
                {clinic.clinic_name}
              </p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Doctor
              </p>
              <p className="mt-1 font-medium text-slate-900">
                {clinic.doctor_name || "—"}
              </p>
            </div>
          </div>

          <p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
            This is a shared receptionist account. The clinic owner manages its
            registered email and shift-code access from Clinic Settings.
          </p>
        </section>
      </div>
    </ClinicOwnerShell>
  );
}
