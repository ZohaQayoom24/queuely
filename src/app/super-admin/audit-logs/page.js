import Link from "next/link";
import { getSuperAdminAuditLogs } from "@/lib/super-admin-dashboard";

const actionStyles = {
  create: "border-blue-200 bg-blue-50 text-blue-700",
  activate: "border-emerald-200 bg-emerald-50 text-emerald-700",
  deactivate: "border-orange-200 bg-orange-50 text-orange-700",
  archive: "border-red-200 bg-red-50 text-red-700",
  restore: "border-cyan-200 bg-cyan-50 text-cyan-700",
  update: "border-violet-200 bg-violet-50 text-violet-700",
};

function getActionStyle(action) {
  const normalized = String(action || "").toLowerCase();

  const matchingKey = Object.keys(actionStyles).find((key) =>
    normalized.includes(key),
  );

  return (
    actionStyles[matchingKey] || "border-slate-200 bg-slate-50 text-slate-600"
  );
}

function formatAction(action) {
  return String(action || "Unknown")
    .replaceAll("_", " ")
    .replaceAll(".", " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDetails(details) {
  if (!details) return "No additional details";

  let parsed = details;

  if (typeof details === "string") {
    try {
      parsed = JSON.parse(details);
    } catch {
      return details;
    }
  }

  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    return String(parsed);
  }

  const entries = Object.entries(parsed).slice(0, 3);

  if (!entries.length) return "No additional details";

  return entries
    .map(([key, value]) => {
      const label = key
        .replace(/([A-Z])/g, " $1")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

      const displayValue =
        value === null || value === undefined
          ? "—"
          : typeof value === "object"
            ? JSON.stringify(value)
            : String(value);

      return `${label}: ${displayValue}`;
    })
    .join(" · ");
}

function getInitials(name) {
  if (!name) return "SA";

  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function StatCard({
  title,
  value,
  detail,
  icon,
  glow,
  iconStyle,
  shadow,
  index,
}) {
  return (
    <article
      style={{ animationDelay: `${index * 100}ms` }}
      className={`group relative isolate min-h-[155px] overflow-hidden rounded-[26px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.07),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 hover:border-white hover:shadow-[0_20px_45px_rgba(35,75,140,0.12)] ${shadow} animate-[fadeUp_750ms_cubic-bezier(0.22,1,0.36,1)_both]`}
    >
      <div
        className={`pointer-events-none absolute -right-12 -top-16 -z-10 h-44 w-44 rounded-full bg-gradient-to-br ${glow} blur-3xl transition-transform duration-700 group-hover:scale-150`}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-slate-500">
          {title}
        </span>

        <span
          className={`flex h-10 w-10 items-center justify-center rounded-2xl border text-lg shadow-sm transition-all duration-500 group-hover:scale-110 group-hover:rotate-3 ${iconStyle}`}
        >
          {icon}
        </span>
      </div>

      <div className="mt-7 text-[36px] font-bold leading-none tracking-tight text-[#142344]">
        {value}
      </div>

      <p className="mt-3 text-[11px] font-medium text-slate-400">{detail}</p>
    </article>
  );
}

export default async function SuperAdminAuditLogsPage({ searchParams }) {
  const params = await searchParams;

  const search = String(params?.search || "").trim();
  const action = String(params?.action || "");
  const from = String(params?.from || "");
  const to = String(params?.to || "");

  const result = await getSuperAdminAuditLogs({
    page: params?.page,
    search,
    action,
    from,
    to,
  });

  const { logs, total, actions, currentPage, totalPages } = result;

  const stats = [
    {
      title: "Total Activities",
      value: total,
      detail: "Matching activity records",
      icon: "◈",
      glow: "from-blue-400/20 to-blue-500/5",
      iconStyle: "bg-blue-500/10 text-blue-600 border-blue-200/60",
      shadow: "hover:shadow-blue-500/10",
    },
    {
      title: "Current Page",
      value: `${currentPage}/${Math.max(totalPages, 1)}`,
      detail: "Activity pages",
      icon: "▤",
      glow: "from-cyan-400/20 to-cyan-500/5",
      iconStyle: "bg-cyan-500/10 text-cyan-600 border-cyan-200/60",
      shadow: "hover:shadow-cyan-500/10",
    },
    {
      title: "Event Types",
      value: actions.length,
      detail: "Recorded action categories",
      icon: "⌘",
      glow: "from-violet-400/20 to-violet-500/5",
      iconStyle: "bg-violet-500/10 text-violet-600 border-violet-200/60",
      shadow: "hover:shadow-violet-500/10",
    },
  ];

  function pageUrl(page) {
    const query = new URLSearchParams();

    if (search) query.set("search", search);
    if (action) query.set("action", action);
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    if (page > 1) query.set("page", String(page));

    const queryString = query.toString();

    return `/super-admin/audit-logs${queryString ? `?${queryString}` : ""}`;
  }

  return (
    <div className="space-y-8">
      {/* Page Heading */}
      <section className="flex flex-col justify-between gap-5 animate-[fadeUp_700ms_ease_both] sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            PLATFORM SECURITY
          </span>

          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            Audit Logs
          </h1>

          <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-500">
            Track platform activities, monitor administrative actions and
            maintain a transparent history of important events.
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
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat, index) => (
          <StatCard key={stat.title} {...stat} index={index} />
        ))}
      </section>

      {/* Activity Directory */}
      <section
        style={{ animationDelay: "350ms" }}
        className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl animate-[fadeUp_800ms_ease_both] sm:p-8"
      >
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-gradient-to-br from-blue-400/10 to-cyan-400/5 blur-3xl" />

        <div className="relative mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="text-[10px] font-bold tracking-[0.22em] text-blue-500">
              ACTIVITY HISTORY
            </span>

            <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
              Platform Activity
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              Review administrative actions recorded by Queuely.
            </p>
          </div>

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/70 text-xl text-blue-500 shadow-sm">
            ◷
          </div>
        </div>

        {/* Search and Filters */}
        <form
          method="GET"
          className="relative mb-6 flex flex-col gap-3 rounded-2xl border border-white/90 bg-white/45 p-4 shadow-[0_5px_20px_rgba(35,75,140,0.04)] backdrop-blur-xl lg:flex-row lg:flex-wrap"
        >
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-blue-400">
              ⌕
            </span>

            <input
              type="search"
              name="search"
              defaultValue={search}
              placeholder="Search user, clinic, IP, action or details..."
              className="min-h-11 w-full rounded-xl border border-blue-100/70 bg-white/65 py-2.5 pl-11 pr-4 text-sm text-slate-700 outline-none transition-all duration-300 placeholder:text-slate-400 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100/50"
            />
          </div>

          <select
            name="action"
            defaultValue={action}
            className="min-h-11 rounded-xl border border-blue-100/70 bg-white/65 px-4 py-2.5 text-sm text-slate-600 outline-none transition-all duration-300 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100/50"
          >
            <option value="">All Actions</option>

            {actions.map((item) => (
              <option key={item} value={item}>
                {formatAction(item)}
              </option>
            ))}
          </select>

          <input
            type="date"
            name="from"
            aria-label="From date"
            defaultValue={from}
            className="min-h-11 rounded-xl border border-blue-100/70 bg-white/65 px-3 py-2.5 text-xs text-slate-600 outline-none transition-all focus:border-blue-300 focus:ring-4 focus:ring-blue-100/50"
          />

          <input
            type="date"
            name="to"
            aria-label="To date"
            defaultValue={to}
            min={from || undefined}
            className="min-h-11 rounded-xl border border-blue-100/70 bg-white/65 px-3 py-2.5 text-xs text-slate-600 outline-none transition-all focus:border-blue-300 focus:ring-4 focus:ring-blue-100/50"
          />

          <button
            type="submit"
            className="min-h-11 rounded-xl border border-blue-200/70 bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-[0_4px_15px_rgba(37,99,235,0.18)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-[0_8px_24px_rgba(37,99,235,0.24)]"
          >
            Apply Filters
          </button>

          {(search || action || from || to) && (
            <Link
              href="/super-admin/audit-logs"
              className="flex min-h-11 items-center justify-center rounded-xl border border-slate-200/80 bg-white/60 px-4 text-xs font-bold text-slate-500 transition-all duration-300 hover:bg-white hover:text-blue-600"
            >
              Clear
            </Link>
          )}
        </form>

        {/* Activity Table */}
        <div className="relative overflow-hidden rounded-2xl border border-white/90 bg-white/35">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead>
                <tr className="border-b border-blue-100/70 bg-blue-50/40 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">
                  <th className="px-5 py-4">Activity</th>
                  <th className="px-5 py-4">Performed By</th>
                  <th className="px-5 py-4">Clinic</th>
                  <th className="px-5 py-4">Affected Record</th>
                  <th className="px-5 py-4">IP Address</th>
                  <th className="px-5 py-4">Date & Time</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-blue-50/80">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    className="group transition-all duration-300 hover:bg-blue-50/40"
                  >
                    <td className="px-5 py-5">
                      <span
                        className={`inline-flex rounded-full border px-3 py-1.5 text-[10px] font-bold ${getActionStyle(log.action)}`}
                      >
                        {formatAction(log.action)}
                      </span>

                      <p className="mt-2 max-w-[220px] truncate text-[10px] text-slate-400">
                        {formatDetails(log.details)}
                      </p>
                    </td>

                    <td className="px-5 py-5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-cyan-50 text-[10px] font-bold text-blue-600 shadow-sm">
                          {getInitials(log.userName)}
                        </div>

                        <div>
                          <p className="text-xs font-bold text-[#172b4d]">
                            {log.userName || "System / Deleted User"}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            User ID: {log.actorUserId ?? "—"}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-5">
                      <p className="text-xs font-semibold text-slate-600">
                        {log.clinicName || "Platform Level"}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        Clinic ID: {log.clinicId ?? "—"}
                      </p>
                    </td>

                    <td className="px-5 py-5">
                      <p className="text-xs font-semibold capitalize text-slate-600">
                        {log.entityType || "—"}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        Record ID: {log.entityId ?? "—"}
                      </p>
                    </td>

                    <td className="px-5 py-5">
                      <span className="font-mono text-[11px] text-slate-500">
                        {log.ipAddress || "—"}
                      </span>
                    </td>

                    <td className="px-5 py-5">
                      <span className="whitespace-nowrap text-xs font-medium text-slate-500">
                        {log.createdAt}
                      </span>
                    </td>
                  </tr>
                ))}

                {logs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-cyan-50 text-3xl text-blue-400 shadow-sm">
                        ◷
                      </div>

                      <h3 className="mt-4 text-sm font-bold text-[#172b4d]">
                        No activity found
                      </h3>

                      <p className="mx-auto mt-2 max-w-sm text-xs leading-6 text-slate-400">
                        No audit records match your current filters. Try
                        changing your search or date range.
                      </p>

                      {(search || action || from || to) && (
                        <Link
                          href="/super-admin/audit-logs"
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

        {/* Pagination */}
        <div className="relative mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <p className="text-[11px] font-medium text-slate-400">
            Showing{" "}
            <strong className="text-slate-600">
              {logs.length ? (currentPage - 1) * 15 + 1 : 0}
              {"–"}
              {(currentPage - 1) * 15 + logs.length}
            </strong>{" "}
            of <strong className="text-slate-600">{total}</strong> activities
          </p>

          <div className="flex items-center gap-2">
            {currentPage > 1 ? (
              <Link
                href={pageUrl(currentPage - 1)}
                className="rounded-xl border border-blue-100 bg-white/70 px-4 py-2.5 text-xs font-bold text-slate-600 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:text-blue-600"
              >
                ← Previous
              </Link>
            ) : (
              <span className="cursor-not-allowed rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs font-bold text-slate-300">
                ← Previous
              </span>
            )}

            <span className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2.5 text-xs font-bold text-blue-600">
              {currentPage} / {Math.max(totalPages, 1)}
            </span>

            {currentPage < totalPages ? (
              <Link
                href={pageUrl(currentPage + 1)}
                className="rounded-xl border border-blue-100 bg-white/70 px-4 py-2.5 text-xs font-bold text-slate-600 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:text-blue-600"
              >
                Next →
              </Link>
            ) : (
              <span className="cursor-not-allowed rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs font-bold text-slate-300">
                Next →
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer
        style={{ animationDelay: "650ms" }}
        className="flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400 animate-[fadeUp_800ms_ease_both]"
      >
        <span className="font-bold text-blue-500/70">QUEUELY</span>
        <span>PLATFORM ACTIVITY & SECURITY MONITORING</span>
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
