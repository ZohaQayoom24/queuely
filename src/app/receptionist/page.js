import pool from "@/lib/db";
import ClinicOwnerShell from "@/components/clinic-owner/ClinicOwnerShell";
import { requireRole } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";

export const dynamic = "force-dynamic";

function getClinicDate(timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function formatTime(value, timeZone) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-PK", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDate(date, timeZone) {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function StatCard({ label, value, detail, icon, accent }) {
  return (
    <article className="group relative isolate min-h-[165px] overflow-hidden rounded-[25px] border border-white/90 bg-white/65 p-5 shadow-[0_12px_35px_rgba(35,75,140,0.07)] backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(35,75,140,0.12)] sm:p-6">
      <div
        className={`pointer-events-none absolute -right-10 -top-12 -z-10 h-36 w-36 rounded-full blur-3xl ${accent}`}
      />

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-500">{label}</p>
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 text-xl text-blue-600">
          {icon}
        </span>
      </div>

      <p className="mt-7 text-[38px] font-bold leading-none tracking-tight text-[#172b4d]">
        {value}
      </p>

      <p className="mt-3 text-xs font-medium text-slate-400">{detail}</p>
    </article>
  );
}

export default async function ReceptionistDashboard() {
  const { user, clinicId } = await requireRole([ROLES.RECEPTIONIST]);

  let clinic = null;

  let stats = {
    total: 0,
    waiting: 0,
    serving: 0,
    completed: 0,
  };

  let recentTokens = [];
  let recentActivity = [];
  let dataError = false;
  let timeZone = "Asia/Karachi";

  try {
    const [clinicRows] = await pool.execute(
      `SELECT
         c.clinic_name,
         c.doctor_name,
         cs.timezone,
         cs.is_open,
         cs.queue_paused
       FROM clinics c
       LEFT JOIN clinic_settings cs ON cs.clinic_id = c.id
       WHERE c.id = ?
         AND c.is_active = 1
         AND c.archived_at IS NULL
       LIMIT 1`,
      [clinicId],
    );

    if (clinicRows.length === 0) {
      throw new Error("Clinic not found.");
    }

    clinic = clinicRows[0];
    timeZone = clinic.timezone || timeZone;

    const today = getClinicDate(timeZone);

    const [statRows] = await pool.execute(
      `SELECT
         COUNT(*) AS total,
         SUM(status = 'waiting') AS waiting,
         SUM(status IN ('called', 'in_service')) AS serving,
         SUM(status = 'completed') AS completed
       FROM tokens
       WHERE clinic_id = ?
         AND token_date = ?`,
      [clinicId, today],
    );

    const row = statRows[0] || {};

    stats = {
      total: Number(row.total || 0),
      waiting: Number(row.waiting || 0),
      serving: Number(row.serving || 0),
      completed: Number(row.completed || 0),
    };

    const [tokenRows] = await pool.execute(
      `SELECT
         id,
         token_number,
         patient_name,
         booking_source,
         status,
         created_at
       FROM tokens
       WHERE clinic_id = ?
         AND token_date = ?
       ORDER BY token_number DESC
       LIMIT 6`,
      [clinicId, today],
    );

    recentTokens = tokenRows;

    const [activityRows] = await pool.execute(
      `SELECT
         qe.id,
         qe.event_type,
         qe.created_at,
         t.token_number
       FROM queue_events qe
       LEFT JOIN tokens t
         ON t.id = qe.token_id
        AND t.clinic_id = qe.clinic_id
       WHERE qe.clinic_id = ?
       ORDER BY qe.created_at DESC
       LIMIT 5`,
      [clinicId],
    );

    recentActivity = activityRows;
  } catch (error) {
    console.error("Receptionist dashboard error:", error.message);
    dataError = true;
  }

  const eventLabels = {
    token_created: "New token created",
    token_called: "Patient called",
    token_recalled: "Patient recalled",
    token_started: "Consultation started",
    token_completed: "Consultation completed",
    token_skipped: "Token skipped",
    token_cancelled: "Token cancelled",
    priority_changed: "Queue priority updated",
    delay_updated: "Doctor delay updated",
    queue_paused: "Queue paused",
    queue_resumed: "Queue resumed",
    clinic_opened: "Clinic opened",
    clinic_closed: "Clinic closed",
  };

  return (
    <ClinicOwnerShell
      user={user}
      clinic={{
        name: clinic?.clinic_name || "Your Clinic",
        doctorName: clinic?.doctor_name || "",
      }}
      isReceptionist
    >
      <div className="space-y-7">
        {/* Welcome */}
        <section className="flex flex-col justify-between gap-4 animate-[fadeUp_700ms_ease_both] sm:flex-row sm:items-end">
          <div>
            <span className="text-[10px] font-bold tracking-[0.22em] text-blue-600">
              YOUR CLINIC AT A GLANCE
            </span>

            <h2 className="mt-2 text-[27px] font-bold tracking-tight text-[#172b4d] sm:text-[34px]">
              Welcome back!
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500 sm:text-[15px]">
              {clinic?.clinic_name || "Your clinic"} ·{" "}
              {formatDate(new Date(), timeZone)}
            </p>
          </div>

          <div className="flex w-fit items-center gap-2 rounded-2xl border border-white/90 bg-white/65 px-4 py-3 text-sm font-semibold text-slate-600 shadow-sm backdrop-blur-xl">
            <span
              className={`h-2 w-2 rounded-full ${
                clinic?.is_open ? "bg-emerald-500" : "bg-slate-400"
              }`}
            />
            {clinic?.is_open ? "Clinic Open" : "Clinic Closed"}
          </div>
        </section>

        {dataError && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
            Dashboard information could not be loaded. Please refresh the page
            or try again later.
          </div>
        )}

        {/* Statistics */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <StatCard
            label="Today's Tokens"
            value={stats.total}
            detail="All tokens generated today"
            icon="▦"
            accent="bg-blue-300/30"
          />
          <StatCard
            label="Waiting Patients"
            value={stats.waiting}
            detail="Patients waiting in queue"
            icon="◷"
            accent="bg-amber-300/30"
          />
          <StatCard
            label="Currently Serving"
            value={stats.serving}
            detail="Called or in consultation"
            icon="◉"
            accent="bg-indigo-300/30"
          />
          <StatCard
            label="Completed Today"
            value={stats.completed}
            detail="Successfully completed tokens"
            icon="✓"
            accent="bg-emerald-300/30"
          />
        </section>

        {/* Queue status and today's tokens */}
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-[0.85fr_1.4fr]">
          <article className="overflow-hidden rounded-[27px] border border-white/90 bg-white/65 p-6 shadow-[0_12px_35px_rgba(35,75,140,0.06)] backdrop-blur-2xl sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold tracking-[0.2em] text-blue-600">
                  QUEUE OVERVIEW
                </span>
                <h3 className="mt-2 text-xl font-bold text-[#172b4d]">
                  Live Queue
                </h3>
              </div>

              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-xl text-blue-600">
                ◉
              </span>
            </div>

            <div className="mt-7 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-5">
              <p className="text-xs font-semibold text-slate-500">
                Patients currently waiting
              </p>
              <p className="mt-2 text-4xl font-bold text-blue-700">
                {stats.waiting}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {clinic?.queue_paused
                  ? "Queue is currently paused"
                  : "Queue is currently active"}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-100 bg-white/75 p-4">
                <p className="text-xs text-slate-500">In service</p>
                <p className="mt-2 text-2xl font-bold text-[#172b4d]">
                  {stats.serving}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white/75 p-4">
                <p className="text-xs text-slate-500">Completed</p>
                <p className="mt-2 text-2xl font-bold text-emerald-600">
                  {stats.completed}
                </p>
              </div>
            </div>
          </article>

          <article className="min-w-0 overflow-hidden rounded-[27px] border border-white/90 bg-white/65 p-6 shadow-[0_12px_35px_rgba(35,75,140,0.06)] backdrop-blur-2xl sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold tracking-[0.2em] text-blue-600">
                  TODAY&apos;S ACTIVITY
                </span>
                <h3 className="mt-2 text-xl font-bold text-[#172b4d]">
                  Today&apos;s Tokens
                </h3>
              </div>

              <span className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                {stats.total} Total
              </span>
            </div>

            {recentTokens.length > 0 ? (
              <div className="mt-5 space-y-2">
                {recentTokens.map((token) => (
                  <div
                    key={token.id}
                    className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white/70 px-4 py-3 transition hover:border-blue-100 hover:bg-white"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-700">
                      {String(token.token_number).padStart(3, "0")}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#203657]">
                        {token.patient_name}
                      </p>
                      <p className="mt-1 text-[11px] capitalize text-slate-400">
                        {token.booking_source} booking
                      </p>
                    </div>

                    <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-semibold capitalize text-slate-600">
                      {token.status.replace("_", " ")}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex min-h-[210px] flex-col items-center justify-center text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-3xl text-blue-400">
                  ▦
                </div>
                <h4 className="mt-4 text-sm font-bold text-[#203657]">
                  No tokens today
                </h4>
                <p className="mt-2 max-w-xs text-xs leading-5 text-slate-400">
                  Tokens generated by your clinic will appear here.
                </p>
              </div>
            )}
          </article>
        </section>

        {/* Recent clinic activity */}
        <section className="rounded-[27px] border border-white/90 bg-white/65 p-6 shadow-[0_12px_35px_rgba(35,75,140,0.06)] backdrop-blur-2xl sm:p-7">
          <div>
            <span className="text-[10px] font-bold tracking-[0.2em] text-blue-600">
              CLINIC HISTORY
            </span>
            <h3 className="mt-2 text-xl font-bold text-[#172b4d]">
              Recent Activity
            </h3>
          </div>

          {recentActivity.length > 0 ? (
            <div className="mt-5 space-y-3">
              {recentActivity.map((activity) => (
                <div
                  key={activity.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white/65 p-4"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    ◷
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#203657]">
                      {eventLabels[activity.event_type] || "Clinic activity"}
                      {activity.token_number
                        ? ` · Token ${String(activity.token_number).padStart(3, "0")}`
                        : ""}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatTime(activity.created_at, timeZone)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 flex min-h-[130px] items-center justify-center rounded-2xl border border-dashed border-blue-100 bg-white/40 px-4 text-center">
              <p className="text-sm text-slate-400">
                Clinic activity will appear here when queue events are recorded.
              </p>
            </div>
          )}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/80 pt-5 text-[10px] font-semibold tracking-[0.12em] text-slate-400">
          <span>QUEUELY</span>
          <span>SKIP THE QUEUE, NOT THE DOCTOR.</span>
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
    </ClinicOwnerShell>
  );
}
