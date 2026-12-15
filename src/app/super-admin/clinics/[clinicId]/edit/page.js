import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";

import { getSuperAdminClinicDetails } from "@/lib/super-admin-clinic-details";
import EditClinicForm from "./edit-clinic-form";

export default async function EditClinicPage({ params }) {
  await connection();

  const { clinicId } = await params;

  if (!/^[1-9]\d*$/.test(clinicId)) {
    notFound();
  }

  const clinic = await getSuperAdminClinicDetails(clinicId);

  if (!clinic) {
    notFound();
  }

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8 text-black">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <Link
            href={`/super-admin/clinics/${clinic.id}`}
            className="mb-5 inline-flex rounded-xl border border-white/80 bg-white/70 px-4 py-2.5 text-sm font-semibold text-blue-600 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg"
          >
            ← Back to Clinic Details
          </Link>

          <h1 className="text-3xl font-bold tracking-tight text-slate-800">
            Edit Clinic
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Update the clinic profile information below.
          </p>
        </div>

        <div className="rounded-[26px] border border-white/80 bg-white/65 p-6 shadow-[0_12px_40px_rgba(15,23,42,0.07)] backdrop-blur-2xl sm:p-8">
          <EditClinicForm
            clinic={{
              id: clinic.id,
              clinicName: clinic.clinicName,
              doctorName: clinic.doctorName,
              phone: clinic.phone,
              clinicEmail: clinic.email || "",
              address: clinic.address || "",
            }}
          />
        </div>
      </div>
    </main>
  );
}
