import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getSuperAdminClinicDetails } from "@/lib/super-admin-clinic-details";

function formatDate(value) {
  if (!value) return "Not recorded";

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) return "Not recorded";

  return new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function DetailItem({ label, value }) {
  return (
    <div className="rounded-2xl border border-white/80 bg-white/55 p-4 shadow-sm backdrop-blur-xl">
      <p className="text-[10px] font-bold tracking-[0.14em] text-slate-400">
        {label}
      </p>
      <p className="mt-2 break-words text-sm font-semibold text-[#203657]">
        {value || "Not available"}
      </p>
    </div>
  );
}

function Section({ title, subtitle, children }) {
  return (
    <section className="rounded-[26px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl sm:p-7">
      <div className="mb-6">
        <h2 className="text-lg font-bold text-[#172b4d]">{title}</h2>
        <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {children}
      </div>
    </section>
  );
}

export default async function ClinicDetailsPage({ params }) {
  await connection();

  const { clinicId } = await params;

  if (!/^[1-9]\d*$/.test(clinicId)) {
    notFound();
  }

  const clinic = await getSuperAdminClinicDetails(clinicId);

  if (!clinic) {
    notFound();
  }

  const isActive = Number(clinic.isActive) === 1;

  return (
    <div className="space-y-7 animate-[fadeUp_700ms_ease_both]">
      {/* Heading */}
      <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center text-black">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            CLINIC DIRECTORY
          </span>

          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            Clinic Details
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Complete information and subscription overview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/super-admin/clinics/${clinic.id}/edit`}
            className="flex w-fit rounded-2xl border border-blue-200/70 bg-white/70 px-5 py-3 text-sm font-semibold text-blue-600 shadow-[0_4px_15px_rgba(37,99,235,0.08)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50 hover:shadow-[0_8px_24px_rgba(37,99,235,0.18)]"
          >
           <p classname="text-blue-600">Edit Clinic</p> 
          </Link>
          <Link
            href="/super-admin/clinics"
            className=" flex gap-2 w-fit rounded-2xl border border-white/80 bg-white/70 px-5 py-3 text-sm font-semibold text-blue-600 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg"
          >
            ←<p classname="text-black">Back to Clinics</p> 
          </Link>
        </div>
      </section>

      {/* Clinic Overview */}
      <section className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/60 p-6 shadow-[0_15px_45px_rgba(35,75,140,0.08)] backdrop-blur-2xl sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-blue-400/15 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <span className="text-[10px] font-bold tracking-[0.2em] text-blue-500">
              CLINIC PROFILE
            </span>

            <h2 className="mt-3 text-2xl font-bold text-[#142344]">
              {clinic.clinicName}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              {clinic.doctorName || "No doctor name recorded"}
            </p>
          </div>

          <span
            className={`w-fit rounded-full border px-4 py-2 text-xs font-bold ${
              isActive
                ? "border-emerald-200/70 bg-white/70 text-emerald-600 shadow-[0_4px_15px_rgba(16,185,129,0.08)]"
                : "border-rose-200/70 bg-white/70 text-rose-600 shadow-[0_4px_15px_rgba(244,63,94,0.08)]"
            }`}
          >
            {isActive ? "Active Clinic" : "Inactive Clinic"}
          </span>
        </div>
      </section>

      {/* Clinic Information */}
      <Section
        title="Clinic Information"
        subtitle="Basic registration and business information."
      >
        <DetailItem label="CLINIC NAME" value={clinic.clinicName} />
        <DetailItem label="DOCTOR NAME" value={clinic.doctorName} />
        <DetailItem label="CLINIC ID" value={clinic.id} />
        <DetailItem label="CLINIC SLUG" value={clinic.slug} />
        <DetailItem label="PHONE NUMBER" value={clinic.phone} />
        <DetailItem label="CLINIC EMAIL" value={clinic.email} />
        <DetailItem label="ADDRESS" value={clinic.address} />
        <DetailItem
          label="REGISTRATION DATE"
          value={formatDate(clinic.createdAt)}
        />
        <DetailItem
          label="LAST ACTIVATION DATE"
          value={formatDate(clinic.activatedAt)}
        />
      </Section>

      {/* Owner Information */}
      <Section
        title="Owner Information"
        subtitle="Registered clinic owner account details."
      >
        <DetailItem label="OWNER NAME" value={clinic.ownerName} />
        <DetailItem label="OWNER EMAIL" value={clinic.ownerEmail} />
      </Section>

      {/* Subscription Information */}
      <Section
        title="Subscription Information"
        subtitle="Latest subscription record associated with this clinic."
      >
        <DetailItem
          label="SUBSCRIPTION STATUS"
          value={clinic.subscriptionStatus}
        />
        <DetailItem label="BILLING CYCLE" value={clinic.billingCycle} />
        <DetailItem
          label="SUBSCRIPTION AMOUNT"
          value={
            clinic.subscriptionAmount != null
              ? `${clinic.currency || "PKR"} ${clinic.subscriptionAmount}`
              : "Not available"
          }
        />
        <DetailItem
          label="SUBSCRIPTION START"
          value={formatDate(clinic.subscriptionStartDate)}
        />
        <DetailItem
          label="SUBSCRIPTION END"
          value={formatDate(clinic.subscriptionEndDate)}
        />
      </Section>

      {/* Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400">
        <span className="font-bold text-blue-500/70">QUEUELY</span>
        <span>SMART CLINIC QUEUE MANAGEMENT</span>
      </footer>

      <style>{`
        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translateY(18px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
