import Link from "next/link";
import {
  getSuperAdminDashboardStats,
  getSuperAdminDashboardActivity,
} from "@/lib/super-admin-dashboard";
import { getPlatformSettings } from "@/services/platformSettingsService";
import { connection } from "next/server";

export const metadata = {
  title: "Dashboard",
};

const quickItems = [
  {
    title: "Clinic Management",
    detail: "Manage registered clinics",
    icon: "⌂",
    iconStyle: "bg-blue-500/10 text-blue-600",
    href: "/super-admin/clinics",
  },
  {
    title: "Subscriptions",
    detail: "Monitor clinic plans",
    icon: "◈",
    iconStyle: "bg-purple-500/10 text-purple-600",
    href: "/super-admin/subscriptions",
  },
  {
    title: "Payment Management",
    detail: "Manage platform payments",
    icon: "◎",
    iconStyle: "bg-cyan-500/10 text-cyan-600",
    href: "/super-admin/payments",
  },
];

function getActivityLabel(eventType) {
  const labels = {
    clinic_created: "New clinic registered",
    clinic_activated: "Clinic activated",
    clinic_deactivated: "Clinic deactivated",
    clinic_archived: "Clinic archived",
    clinic_restored: "Clinic restored",
  };

  return labels[eventType] || eventType.replaceAll("_", " ");
}

export default async function SuperAdminDashboard() {
  await connection();

  const [dashboardStats, recentActivity, settings] = await Promise.all([
    getSuperAdminDashboardStats(),
    getSuperAdminDashboardActivity(),
    getPlatformSettings(),
  ]);

  const platformName = settings.platform_name?.trim() || "Queuely";

  const stats = [
    {
      title: "Total Clinics",
      value: dashboardStats.totalClinics,
      detail: "Registered on platform",
      icon: "⌂",
      tone: "blue",
      glow: "from-blue-400/20 to-blue-500/5",
      iconStyle: "bg-blue-500/10 text-blue-600 border-blue-200/60",
      shadow: "hover:shadow-blue-500/10",
    },
    {
      title: "Active Clinics",
      value: dashboardStats.activeClinics,
      detail: "Currently active",
      icon: "◈",
      tone: "cyan",
      glow: "from-cyan-400/20 to-cyan-500/5",
      iconStyle: "bg-cyan-500/10 text-cyan-600 border-cyan-200/60",
      shadow: "hover:shadow-cyan-500/10",
    },
    {
      title: "Free Trials",
      value: dashboardStats.freeTrials,
      detail: "Clinics on trial",
      icon: "✧",
      tone: "purple",
      glow: "from-purple-400/20 to-purple-500/5",
      iconStyle: "bg-purple-500/10 text-purple-600 border-purple-200/60",
      shadow: "hover:shadow-purple-500/10",
    },
    {
      title: "Expired Clinics",
      value: dashboardStats.expiredClinics,
      detail: "Require attention",
      icon: "◷",
      tone: "orange",
      glow: "from-orange-400/20 to-orange-500/5",
      iconStyle: "bg-orange-500/10 text-orange-600 border-orange-200/60",
      shadow: "hover:shadow-orange-500/10",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Section */}
      <section className="flex flex-col justify-between gap-5 animate-[fadeUp_700ms_ease_both] sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            YOUR CONTROL CENTER
          </span>

          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            Dashboard Overview
          </h1>

          <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-500">
            Monitor your {platformName} platform and manage your clinic network.
          </p>
        </div>

        <div className="flex w-fit items-center gap-2.5 rounded-2xl border border-white/80 bg-white/60 px-4 py-3 text-sm font-semibold text-slate-600 shadow-[0_8px_30px_rgba(40,80,150,0.06)] backdrop-blur-xl">
          <span className="text-xl text-blue-500">◷</span>
          {platformName} Dashboard
        </div>
      </section>

      {/* Statistics Cards */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <article
            key={stat.title}
            style={{ animationDelay: `${index * 120}ms` }}
            className={`group relative isolate min-h-[190px] overflow-hidden rounded-[26px] border border-white/80 bg-white/55 p-6 shadow-[0_12px_40px_rgba(35,75,140,0.07),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 hover:border-white hover:shadow-[0_20px_45px_rgba(35,75,140,0.12)] ${stat.shadow} animate-[fadeUp_750ms_cubic-bezier(0.22,1,0.36,1)_both]`}
          >
            <div
              className={`pointer-events-none absolute -right-12 -top-16 -z-10 h-44 w-44 rounded-full bg-gradient-to-br ${stat.glow} blur-3xl transition-transform duration-700 group-hover:scale-150`}
            />

            <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-white to-transparent text-[#142541] bg-[linear-gradient(145deg,rgba(255,255,255,0.78),rgba(219,234,254,0.67),rgba(224,231,255,0.72))] border border-[rgba(255,255,255,0.92)] rounded-[28px] backdrop-blur-[28px] [backdrop-filter:saturate(150%)] shadow-[0_28px_70px_rgba(37,99,235,0.18),0_12px_30px_rgba(79,70,229,0.1),inset_0_1px_2px_rgba(255,255,255,0.95)] animate-[authCardFloat_7s_ease-in-out_infinite] transition-[box-shadow,border-color] duration-[350ms] [will-change:transform]" />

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

      {/* Lower Panels */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.35fr_1fr]">
        {/* Platform Activity */}
        <article
          style={{ animationDelay: "520ms" }}
          className="relative min-h-[340px] overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-6 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl animate-[fadeUp_800ms_ease_both] sm:p-8"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold tracking-[0.22em] text-blue-500">
                PLATFORM MONITOR
              </span>

              <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
                Platform Activity
              </h2>
            </div>

            <span className="flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              Live Records
            </span>
          </div>

          {recentActivity.length > 0 ? (
            <div className="mt-6 max-h-[250px] space-y-3 overflow-y-auto pr-2">
              {recentActivity.map((activity) => (
                <div
                  key={activity.id}
                  className="flex gap-3 rounded-2xl border border-blue-50 bg-white/65 p-4 transition-colors hover:bg-white/90"
                >
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.35)]" />

                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-[#203657]">
                      {getActivityLabel(activity.eventType)}
                    </h3>

                    <p className="mt-1 truncate text-xs text-slate-500">
                      {activity.clinicName || "Unknown clinic"}
                      {" · "}
                      {activity.userName || "System"}
                    </p>

                    <p className="mt-2 text-[11px] font-medium text-blue-500">
                      {activity.createdAt}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex min-h-[220px] flex-col items-center justify-center px-4 text-center">
              <div className="relative mb-5 flex h-[76px] w-[76px] items-center justify-center rounded-[25px] border border-blue-100/80 bg-gradient-to-br from-white to-blue-50/70 text-4xl text-blue-400 shadow-[0_10px_30px_rgba(59,130,246,0.09)]">
                <div className="absolute inset-2 rounded-[19px] border border-white/90" />
                <span className="relative">⌁</span>
              </div>

              <h3 className="text-base font-bold text-[#203657]">
                No activity yet
              </h3>

              <p className="mt-2 max-w-[320px] text-sm leading-6 text-slate-400">
                Recent platform events will appear here when activity is
                recorded.
              </p>
            </div>
          )}
        </article>

        {/* Quick Overview */}
        <article
          style={{ animationDelay: "650ms" }}
          className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-6 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl animate-[fadeUp_800ms_ease_both] sm:p-8"
        >
          <div className="mb-7 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold tracking-[0.22em] text-blue-500">
                QUICK ACCESS
              </span>

              <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
                Quick Overview
              </h2>
            </div>

            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-purple-100 bg-purple-50/70 text-lg text-purple-500">
              ✦
            </span>
          </div>

          <div className="space-y-3">
            {quickItems.map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="group flex items-center gap-3 rounded-2xl border border-transparent bg-white/45 p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-100/80 hover:bg-white/90 hover:shadow-[0_8px_25px_rgba(40,90,160,0.07)]"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl transition-transform duration-300 group-hover:scale-110 ${item.iconStyle}`}
                >
                  {item.icon}
                </span>

                <div className="min-w-0 flex-1">
                  <strong className="block text-sm font-bold text-[#203657]">
                    {item.title}
                  </strong>

                  <span className="mt-1 block text-xs text-slate-400">
                    {item.detail}
                  </span>
                </div>

                <span className="text-lg text-slate-300 transition-all duration-300 group-hover:translate-x-1 group-hover:text-blue-500">
                  →
                </span>
              </Link>
            ))}
          </div>
        </article>
      </section>

      {/* Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400">
        <span className="font-bold text-blue-500/70">
          {platformName.toUpperCase()}
        </span>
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
