import Link from "next/link";
import { getSuperAdminClinics } from "@/lib/super-admin-clinics";
import ClinicsTable from "./clinics-table";

export default async function SuperAdminClinicsPage() {
  const clinics = await getSuperAdminClinics();

  const activeClinics = clinics.filter(
    (clinic) => Number(clinic.isActive) === 1,
  ).length;

  const inactiveClinics = clinics.length - activeClinics;

  const stats = [
    {
      title: "Total Clinics",
      value: clinics.length,
      detail: "Registered on platform",
      icon: "⌂",
      glow: "from-blue-400/20 to-blue-500/5",
      iconStyle: "bg-blue-500/10 text-blue-600 border-blue-200/60",
      shadow: "hover:shadow-blue-500/10",
    },
    {
      title: "Active Clinics",
      value: activeClinics,
      detail: "Currently active",
      icon: "◈",
      glow: "from-cyan-400/20 to-cyan-500/5",
      iconStyle: "bg-cyan-500/10 text-cyan-600 border-cyan-200/60",
      shadow: "hover:shadow-cyan-500/10",
    },
    {
      title: "Inactive Clinics",
      value: inactiveClinics,
      detail: "Currently deactivated",
      icon: "◷",
      glow: "from-orange-400/20 to-orange-500/5",
      iconStyle: "bg-orange-500/10 text-orange-600 border-orange-200/60",
      shadow: "hover:shadow-orange-500/10",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Page Heading */}
      <section className="flex flex-col justify-between gap-5 animate-[fadeUp_700ms_ease_both] sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            PLATFORM MANAGEMENT
          </span>

          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            Clinics Management
          </h1>

          <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-500">
            Manage and monitor all registered clinics on your Queuely platform.
          </p>
        </div>

        <Link
          href="/super-admin"
          className="flex w-fit items-center gap-2.5 rounded-2xl border border-white/80 bg-white/60 px-4 py-3 text-sm font-semibold shadow-[0_8px_30px_rgba(40,80,150,0.06)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg"
        >
          <span className="text-lg text-blue-500">←</span>
          <p className="text-slate-800">Back to Dashboard</p>
        </Link>
      </section>

      {/* Statistics Cards */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat, index) => (
          <article
            key={stat.title}
            style={{ animationDelay: `${index * 120}ms` }}
            className={`group relative isolate min-h-[180px] overflow-hidden rounded-[26px] border border-white/80 bg-white/55 p-6 shadow-[0_12px_40px_rgba(35,75,140,0.07),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 hover:border-white hover:shadow-[0_20px_45px_rgba(35,75,140,0.12)] ${stat.shadow} animate-[fadeUp_750ms_cubic-bezier(0.22,1,0.36,1)_both]`}
          >
            <div
              className={`pointer-events-none absolute -right-12 -top-16 -z-10 h-44 w-44 rounded-full bg-gradient-to-br ${stat.glow} blur-3xl transition-transform duration-700 group-hover:scale-150`}
            />

            <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent" />

            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-500">
                {stat.title}
              </span>

              <span
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border text-xl shadow-sm transition-all duration-500 group-hover:scale-110 group-hover:rotate-3 ${stat.iconStyle}`}
              >
                {stat.icon}
              </span>
            </div>

            <div className="mt-7 text-[38px] font-bold leading-none tracking-tight text-[#142344]">
              {stat.value}
            </div>

            <div className="mt-3 text-xs font-medium text-slate-400">
              {stat.detail}
            </div>

            <div className="absolute bottom-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-white to-transparent" />
          </article>
        ))}
      </section>

      {/* Registered Clinics */}
      <section
        style={{ animationDelay: "520ms" }}
        className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl animate-[fadeUp_800ms_ease_both] sm:p-8"
      >
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="text-[10px] font-bold tracking-[0.22em] text-blue-500">
              CLINIC DIRECTORY
            </span>

            <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
              Registered Clinics
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              All clinics registered on the Queuely platform.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-black">
            <Link
              href="/super-admin/clinics/create"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200/70 bg-blue-600 px-4 py-3 text-xs font-bold text-white shadow-[0_4px_15px_rgba(37,99,235,0.18)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-[0_8px_24px_rgba(37,99,235,0.24)]"
            >
              <span className="flex text-base text-white">+</span>
              <p className="text-xs font-bold text-white">Add New Clinic</p>
            </Link>

            <Link
              href="/super-admin/clinics/archived"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200/70 bg-white/70 px-4 py-3 text-xs font-bold text-amber-700 shadow-[0_4px_15px_rgba(245,158,11,0.08)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-50 hover:shadow-[0_8px_24px_rgba(245,158,11,0.16)]"
            >
              Archived Clinics
            </Link>

            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/70 text-xl text-blue-500">
              ⌂
            </span>
          </div>
        </div>

        <ClinicsTable clinics={clinics} />
      </section>

      {/* Footer */}
      <footer
        style={{ animationDelay: "700ms" }}
        className="flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400 animate-[fadeUp_800ms_ease_both]"
      >
        <span className="font-bold text-blue-500/70">QUEUELY</span>
        <span>SMART CLINIC QUEUE MANAGEMENT</span>
      </footer>

      {/* Page Animation */}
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
