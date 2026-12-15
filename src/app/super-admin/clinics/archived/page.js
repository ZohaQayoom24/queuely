import Link from "next/link";
import { connection } from "next/server";

import { getSuperAdminArchivedClinics } from "@/lib/super-admin-archived-clinics";
import ArchivedClinicsTable from "./archived-clinics-table";

export const metadata = {
  title: "Archived Clinics | Super Admin",
};

export default async function ArchivedClinicsPage() {
  await connection();

  const clinics = await getSuperAdminArchivedClinics();

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8 text-black">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-amber-500">
              Clinic Management
            </p>

            <h1 className="text-3xl font-bold tracking-tight">
              Archived Clinics
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              View and restore clinics that have been archived.
            </p>
          </div>

          <Link
            href="/super-admin/clinics"
            className="inline-flex items-center justify-center rounded-xl border border-blue-200/70 bg-white/70 px-4 py-3 text-sm font-semibold text-blue-600 shadow-[0_4px_15px_rgba(37,99,235,0.08)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50"
          >
            Back to Clinics
          </Link>
        </div>

        <section className="rounded-[26px] border border-white/70 bg-white/65 p-5 shadow-[0_12px_40px_rgba(37,99,235,0.07)] backdrop-blur-2xl sm:p-7">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#203657]">
                Archived Records
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {clinics.length} archived{" "}
                {clinics.length === 1 ? "clinic" : "clinics"}
              </p>
            </div>

            <span className="rounded-full border border-amber-100 bg-amber-50/80 px-3 py-1.5 text-xs font-semibold text-amber-600">
              Archived
            </span>
          </div>

          <ArchivedClinicsTable clinics={clinics} />
        </section>
      </div>
    </main>
  );
}
