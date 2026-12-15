import Link from "next/link";
import { getSuperAdminSubscriptions } from "@/lib/super-admin-dashboard";

const statusConfig = {
  trial: {
    label: "Free Trial",
    style: "border-violet-200/70 bg-violet-50/80 text-violet-700",
    dot: "bg-violet-500",
  },
  active: {
    label: "Active",
    style: "border-emerald-200/70 bg-emerald-50/80 text-emerald-700",
    dot: "bg-emerald-500",
  },
  expired: {
    label: "Expired",
    style: "border-red-200/70 bg-red-50/80 text-red-700",
    dot: "bg-red-500",
  },
  cancelled: {
    label: "Cancelled",
    style: "border-slate-200/70 bg-slate-100/80 text-slate-600",
    dot: "bg-slate-400",
  },
  suspended: {
    label: "Suspended",
    style: "border-orange-200/70 bg-orange-50/80 text-orange-700",
    dot: "bg-orange-500",
  },
};

const filters = [
  { label: "All Subscriptions", value: "all" },
  { label: "Free Trial", value: "trial" },
  { label: "Active", value: "active" },
  { label: "Expired", value: "expired" },
  { label: "Cancelled", value: "cancelled" },
  { label: "Suspended", value: "suspended" },
];

function formatDate(value) {
  if (!value) return "—";

  const date =
    typeof value === "string"
      ? new Date(`${value.slice(0, 10)}T00:00:00`)
      : new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatAmount(amount, currency = "PKR") {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

function getRemainingDays(endDate) {
  if (!endDate) return null;

  const end = new Date(`${String(endDate).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(end.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return Math.ceil((end.getTime() - today.getTime()) / 86400000);
}

function getClinicInitials(name) {
  return (name || "C")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function StatCard({ stat, index }) {
  return (
    <article
      key={stat.title}
      style={{ animationDelay: `${index * 100}ms` }}
      className={`group relative isolate min-h-[170px] overflow-hidden rounded-[26px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.07),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 hover:border-white hover:shadow-[0_20px_45px_rgba(35,75,140,0.12)] ${stat.shadow} animate-[fadeUp_750ms_cubic-bezier(0.22,1,0.36,1)_both]`}
    >
      <div
        className={`pointer-events-none absolute -right-12 -top-16 -z-10 h-44 w-44 rounded-full bg-gradient-to-br ${stat.glow} blur-3xl transition-transform duration-700 group-hover:scale-150`}
      />

      <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent" />

      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-slate-500">
          {stat.title}
        </span>

        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border text-lg shadow-sm transition-all duration-500 group-hover:scale-110 group-hover:rotate-3 ${stat.iconStyle}`}
        >
          {stat.icon}
        </span>
      </div>

      <div className="mt-7 text-[36px] font-bold leading-none tracking-tight text-[#142344]">
        {stat.value}
      </div>

      <div className="mt-3 text-[11px] font-medium text-slate-400">
        {stat.detail}
      </div>

      <div className="absolute bottom-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-white to-transparent" />
    </article>
  );
}

export default async function SuperAdminSubscriptionsPage({ searchParams }) {
  const subscriptions = await getSuperAdminSubscriptions();
  const params = await searchParams;

  const search = (params?.search || "").trim();

  const selectedStatus = filters.some(
    (filter) => filter.value === params?.status,
  )
    ? params.status
    : "all";

  const stats = [
    {
      title: "Total Subscriptions",
      value: subscriptions.length,
      detail: "All recorded subscriptions",
      icon: "◈",
      glow: "from-blue-400/20 to-blue-500/5",
      iconStyle: "bg-blue-500/10 text-blue-600 border-blue-200/60",
      shadow: "hover:shadow-blue-500/10",
    },
    {
      title: "Active Subscriptions",
      value: subscriptions.filter((s) => s.status === "active").length,
      detail: "Currently active",
      icon: "✓",
      glow: "from-cyan-400/20 to-cyan-500/5",
      iconStyle: "bg-cyan-500/10 text-cyan-600 border-cyan-200/60",
      shadow: "hover:shadow-cyan-500/10",
    },
    {
      title: "Free Trials",
      value: subscriptions.filter((s) => s.status === "trial").length,
      detail: "Clinics on free trial",
      icon: "◷",
      glow: "from-violet-400/20 to-violet-500/5",
      iconStyle: "bg-violet-500/10 text-violet-600 border-violet-200/60",
      shadow: "hover:shadow-violet-500/10",
    },
    {
      title: "Expired",
      value: subscriptions.filter((s) => s.status === "expired").length,
      detail: "Expired subscriptions",
      icon: "⌛",
      glow: "from-orange-400/20 to-orange-500/5",
      iconStyle: "bg-orange-500/10 text-orange-600 border-orange-200/60",
      shadow: "hover:shadow-orange-500/10",
    },
    {
      title: "Suspended",
      value: subscriptions.filter((s) => s.status === "suspended").length,
      detail: "Suspended subscriptions",
      icon: "!",
      glow: "from-red-400/20 to-red-500/5",
      iconStyle: "bg-red-500/10 text-red-600 border-red-200/60",
      shadow: "hover:shadow-red-500/10",
    },
  ];

  const filteredSubscriptions = subscriptions.filter((subscription) => {
    const matchesStatus =
      selectedStatus === "all" || subscription.status === selectedStatus;

    const searchableText = [
      subscription.clinicName,
      subscription.planName,
      subscription.status,
      subscription.billingCycle,
    ]
      .join(" ")
      .toLowerCase();

    return matchesStatus && searchableText.includes(search.toLowerCase());
  });

  return (
    <div className="space-y-8">
      {/* Page Heading */}
      <section className="flex flex-col justify-between gap-5 animate-[fadeUp_700ms_ease_both] sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            PLATFORM MANAGEMENT
          </span>

          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            Subscription Management
          </h1>

          <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-500">
            Manage clinic plans, monitor free trials and track subscription
            status across your Queuely platform.
          </p>
        </div>

        <Link
          href="/super-admin"
          className="flex w-fit items-center gap-2.5 rounded-2xl border border-white/80 bg-white/60 px-4 py-3 text-sm font-semibold shadow-[0_8px_30px_rgba(40,80,150,0.06)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg"
        >
          <span className="text-lg text-blue-500">←</span>
          <span className="text-slate-800">Back to Dashboard</span>
        </Link>
      </section>

      {/* Statistics */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat, index) => (
          <StatCard key={stat.title} stat={stat} index={index} />
        ))}
      </section>

      {/* Subscription Directory */}
      <section
        style={{ animationDelay: "450ms" }}
        className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl animate-[fadeUp_800ms_ease_both] sm:p-8"
      >
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-gradient-to-br from-blue-400/10 to-cyan-400/5 blur-3xl" />

        <div className="relative mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="text-[10px] font-bold tracking-[0.22em] text-blue-500">
              SUBSCRIPTION DIRECTORY
            </span>

            <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
              All Subscriptions
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              View and monitor subscription records from all registered clinics.
            </p>
          </div>

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/70 text-xl text-blue-500 shadow-sm">
            ◈
          </div>
        </div>

        {/* Search and Filters */}
        <form
          method="GET"
          className="relative mb-6 flex flex-col gap-3 rounded-2xl border border-white/90 bg-white/45 p-4 shadow-[0_5px_20px_rgba(35,75,140,0.04)] backdrop-blur-xl lg:flex-row"
        >
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-blue-400">
              ⌕
            </span>

            <input
              type="search"
              name="search"
              defaultValue={search}
              placeholder="Search clinic, plan or billing cycle..."
              className="min-h-11 w-full rounded-xl border border-blue-100/70 bg-white/65 py-2.5 pl-11 pr-4 text-sm text-slate-700 outline-none transition-all duration-300 placeholder:text-slate-400 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100/50"
            />
          </div>

          <select
            name="status"
            defaultValue={selectedStatus}
            className="min-h-11 rounded-xl border border-blue-100/70 bg-white/65 px-4 py-2.5 text-sm text-slate-600 outline-none transition-all duration-300 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100/50"
          >
            {filters.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="min-h-11 rounded-xl border border-blue-200/70 bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-[0_4px_15px_rgba(37,99,235,0.18)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-[0_8px_24px_rgba(37,99,235,0.24)]"
          >
            Apply Filters
          </button>

          {(search || selectedStatus !== "all") && (
            <Link
              href="/super-admin/subscriptions"
              className="flex min-h-11 items-center justify-center rounded-xl border border-slate-200/80 bg-white/60 px-4 text-xs font-bold text-slate-500 transition-all duration-300 hover:bg-white hover:text-blue-600"
            >
              Clear
            </Link>
          )}
        </form>

        {/* Subscription Table */}
        <div className="relative overflow-hidden rounded-2xl border border-white/90 bg-white/35">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead>
                <tr className="border-b border-blue-100/70 bg-blue-50/40 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">
                  <th className="px-5 py-4">Clinic</th>
                  <th className="px-5 py-4">Subscription Plan</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Billing Cycle</th>
                  <th className="px-5 py-4">Amount</th>
                  <th className="px-5 py-4">Start Date</th>
                  <th className="px-5 py-4">Expiry Date</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-blue-50/80">
                {filteredSubscriptions.map((subscription) => {
                  const remainingDays = getRemainingDays(subscription.endDate);

                  const status =
                    statusConfig[subscription.status] || statusConfig.cancelled;

                  return (
                    <tr
                      key={subscription.id}
                      className="group transition-all duration-300 hover:bg-blue-50/40"
                    >
                      <td className="px-5 py-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-cyan-50 text-xs font-bold text-blue-600 shadow-sm transition-all duration-300 group-hover:scale-105 group-hover:shadow-md">
                            {getClinicInitials(subscription.clinicName)}
                          </div>

                          <div>
                            <p className="text-sm font-bold text-[#172b4d] transition-colors group-hover:text-blue-600">
                              {subscription.clinicName}
                            </p>
                            <p className="mt-1 text-[10px] font-medium text-slate-400">
                              Subscription #{subscription.id}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-5">
                        <span className="text-sm font-semibold text-slate-600">
                          {subscription.planName}
                        </span>
                      </td>

                      <td className="px-5 py-5">
                        <span
                          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-bold ${status.style}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${status.dot}`}
                          />
                          {status.label}
                        </span>
                      </td>

                      <td className="px-5 py-5">
                        <span className="rounded-lg border border-slate-200/70 bg-white/60 px-2.5 py-1.5 text-[11px] font-semibold capitalize text-slate-600">
                          {subscription.billingCycle}
                        </span>
                      </td>

                      <td className="px-5 py-5">
                        <span className="text-sm font-bold text-[#172b4d]">
                          {formatAmount(
                            subscription.amount,
                            subscription.currency,
                          )}
                        </span>
                      </td>

                      <td className="px-5 py-5 text-xs font-medium text-slate-500">
                        {formatDate(subscription.startDate)}
                      </td>

                      <td className="px-5 py-5">
                        <p className="text-xs font-semibold text-slate-600">
                          {formatDate(subscription.endDate)}
                        </p>

                        {subscription.status === "trial" &&
                          remainingDays !== null && (
                            <p
                              className={`mt-1 text-[10px] font-semibold ${
                                remainingDays < 0
                                  ? "text-red-500"
                                  : remainingDays <= 2
                                    ? "text-orange-500"
                                    : "text-slate-400"
                              }`}
                            >
                              {remainingDays < 0
                                ? "Past expiry date"
                                : remainingDays === 0
                                  ? "Expires today"
                                  : `${remainingDays} days remaining`}
                            </p>
                          )}
                      </td>
                    </tr>
                  );
                })}

                {filteredSubscriptions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-cyan-50 text-3xl text-blue-400 shadow-sm">
                        ◈
                      </div>

                      <h3 className="mt-4 text-sm font-bold text-[#172b4d]">
                        No subscriptions found
                      </h3>

                      <p className="mx-auto mt-2 max-w-sm text-xs leading-6 text-slate-400">
                        {subscriptions.length === 0
                          ? "Subscription records will appear here when clinics are registered on your platform."
                          : "No records match your current search or status filter. Try adjusting your filters."}
                      </p>

                      {(search || selectedStatus !== "all") && (
                        <Link
                          href="/super-admin/subscriptions"
                          className="mt-4 inline-flex rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs font-bold text-blue-600 transition-all hover:bg-blue-100"
                        >
                          Clear Filters
                        </Link>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 text-[10px] font-medium tracking-wide text-slate-400">
          <span>
            Showing{" "}
            <strong className="text-slate-600">
              {filteredSubscriptions.length}
            </strong>{" "}
            of{" "}
            <strong className="text-slate-600">{subscriptions.length}</strong>{" "}
            subscriptions
          </span>

          <span>ALL AMOUNTS IN RECORDED CURRENCY</span>
        </div>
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
