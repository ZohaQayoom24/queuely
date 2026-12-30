
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const PAGE_SIZE = 15;
const EMPTY_APPOINTMENTS = [];

const formatPKR = (amount) =>
  new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

function getLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const formatDate = (value) => {
  if (!value) return "—";
  const raw = String(value).slice(0, 10);
  const parts = raw.split("-");
  if (parts.length !== 3) return raw;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const raw = String(value);
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function getDateRange(days) {
  const today = new Date();
  const start = new Date();
  start.setDate(today.getDate() - (days - 1));
  return {
    fromDate: getLocalDate(start),
    toDate: getLocalDate(today),
  };
}

async function requestReports(fromDate, toDate, signal) {
  const params = new URLSearchParams({ fromDate, toDate });

  const response = await fetch(
    `/api/clinic-owner/reports?${params.toString()}`,
    {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal,
    },
  );

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to load reports.");
  }

  return result.reports;
}

function StatCard({ label, value, detail, icon, accent }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-[0_8px_30px_rgba(15,23,42,0.04)] backdrop-blur-xl transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_35px_rgba(37,99,235,0.09)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-3 break-words text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-400">{detail}</p>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg ${accent}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function statusLabel(status) {
  return String(status || "unknown")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusStyle(status) {
  const styles = {
    pending_confirmation: "bg-orange-50 text-orange-700",
    waiting: "bg-amber-50 text-amber-700",
    called: "bg-blue-50 text-blue-700",
    in_service: "bg-violet-50 text-violet-700",
    completed: "bg-emerald-50 text-emerald-700",
    skipped: "bg-orange-50 text-orange-700",
    no_show: "bg-rose-50 text-rose-700",
    cancelled: "bg-rose-50 text-rose-700",
  };
  return styles[status] || "bg-slate-100 text-slate-600";
}

export default function ReportsClient() {
  const initialRange = useMemo(() => getDateRange(7), []);
  const [fromDate, setFromDate] = useState(initialRange.fromDate);
  const [toDate, setToDate] = useState(initialRange.toDate);
  const [activeRange, setActiveRange] = useState("7");
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [historySearch, setHistorySearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [bookingFilter, setBookingFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      setReports(await requestReports(fromDate, toDate));
    } catch (err) {
      setError(err.message || "Something went wrong.");
      setReports(null);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      await Promise.resolve();
      setLoading(true);
      setError("");

      try {
        setReports(await requestReports(fromDate, toDate, controller.signal));
      } catch (err) {
        if (err.name !== "AbortError" && !controller.signal.aborted) {
          setError(err.message || "Something went wrong.");
          setReports(null);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [fromDate, toDate]);

  function applyRange(days) {
    const range = getDateRange(days);
    setFromDate(range.fromDate);
    setToDate(range.toDate);
    setActiveRange(String(days));
    setCurrentPage(1);
  }

  const summary = reports?.summary;
  const dailyCollection = reports?.dailyCollection || [];
  const servicePerformance = reports?.servicePerformance || [];
  const appointments = reports?.appointments ?? EMPTY_APPOINTMENTS;

  const filteredAppointments = useMemo(() => {
    const query = historySearch.trim().toLowerCase();

    return appointments.filter((item) => {
      const matchesSearch =
        !query ||
        String(item.patient_name || "")
          .toLowerCase()
          .includes(query) ||
        String(item.patient_phone || "")
          .toLowerCase()
          .includes(query) ||
        String(item.token_number || "")
          .toLowerCase()
          .includes(query) ||
        String(item.serviceName || "")
          .toLowerCase()
          .includes(query);

      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;
      const matchesBooking =
        bookingFilter === "all" || item.booking_source === bookingFilter;
      const matchesPayment =
        paymentFilter === "all" || item.payment_status === paymentFilter;

      return matchesSearch && matchesStatus && matchesBooking && matchesPayment;
    });
  }, [appointments, historySearch, statusFilter, bookingFilter, paymentFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAppointments.length / PAGE_SIZE),
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAppointments = filteredAppointments.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );


  const maxCollection = Math.max(
    ...dailyCollection.map((item) => Number(item.collection || 0)),
    1,
  );

  function exportCSV() {
    if (!filteredAppointments.length) return;

    const headers = [
      "Token",
      "Patient",
      "Phone",
      "Service",
      "Fee",
      "Booking Source",
      "Appointment Status",
      "Payment Status",
      "Appointment Date",
      "Paid At",
    ];

    const rows = filteredAppointments.map((item) => [
      item.token_number,
      item.patient_name,
      item.patient_phone,
      item.serviceName,
      item.fee,
      item.booking_source,
      item.status,
      item.payment_status,
      item.token_date,
      item.paid_at,
    ]);

    const escapeCSV = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCSV).join(","))
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `queuely-reports-${fromDate}-to-${toDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function resetHistoryFilters() {
    setHistorySearch("");
    setStatusFilter("all");
    setBookingFilter("all");
    setPaymentFilter("all");
    setCurrentPage(1);
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-blue-600">Clinic Analytics</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Reports & Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track appointments, clinic performance and cash collection.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCSV}
          disabled={!filteredAppointments.length || loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span>↓</span>
          Export CSV
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-xl">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="mb-3 text-sm font-semibold text-slate-700">
              Report Period
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Today", value: "1" },
                { label: "Last 7 Days", value: "7" },
                { label: "Last 30 Days", value: "30" },
              ].map((range) => (
                <button
                  key={range.value}
                  type="button"
                  onClick={() => applyRange(Number(range.value))}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                    activeRange === range.value
                      ? "bg-blue-600 text-white shadow-md shadow-blue-600/20"
                      : "bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                  }`}
                >
                  {range.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-500">
              From
              <input
                type="date"
                value={fromDate}
                max={toDate}
               onChange={(event) => {
  setFromDate(event.target.value);
  setActiveRange("custom");
  setCurrentPage(1);
}}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-500">
              To
              <input
                type="date"
                value={toDate}
                min={fromDate}
                max={getLocalDate()}
                onChange={(event) => {
  setToDate(event.target.value);
  setActiveRange("custom");
  setCurrentPage(1);
}}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              />
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={loadReports}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !reports ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[1, 2, 3, 4, 5].map((item) => (
            <div
              key={item}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white/70"
            />
          ))}
        </div>
      ) : reports ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Total Appointments"
              value={summary?.totalAppointments ?? 0}
              detail="Appointments in selected period"
              icon="▤"
              accent="bg-blue-50 text-blue-600"
            />
            <StatCard
              label="Cash Collected"
              value={formatPKR(summary?.totalCollection)}
              detail="Payments received; cancelled appointments excluded"
              icon="₨"
              accent="bg-emerald-50 text-emerald-600"
            />
            <StatCard
              label="Completed"
              value={summary?.completedAppointments ?? 0}
              detail="Successfully completed"
              icon="✓"
              accent="bg-indigo-50 text-indigo-600"
            />
            <StatCard
              label="Waiting"
              value={summary?.waitingAppointments ?? 0}
              detail="Currently waiting in queue"
              icon="◷"
              accent="bg-amber-50 text-amber-600"
            />
            <StatCard
              label="Pending Online"
              value={summary?.pendingOnlineAppointments ?? 0}
              detail={`${formatPKR(summary?.pendingOnlineAmount)} awaiting arrival & payment`}
              icon="◷"
              accent="bg-orange-50 text-orange-600"
            />
          </div>

          <section className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-[0_8px_30px_rgba(15,23,42,0.04)] backdrop-blur-xl">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Cash Collection
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Daily collection based on actual payment received date.
                </p>
              </div>
              <p className="text-lg font-bold text-blue-600">
                {formatPKR(summary?.totalCollection)}
              </p>
            </div>

            {dailyCollection.length ? (
              <div className="flex h-56 items-end gap-3 overflow-x-auto border-b border-slate-100 pb-2">
                {dailyCollection.map((item) => {
                  const height = Math.max(
                    (Number(item.collection) / maxCollection) * 100,
                    4,
                  );
                  return (
                    <div
                      key={String(item.date)}
                      className="group flex h-full min-w-12 flex-1 flex-col items-center justify-end gap-2"
                    >
                      <span className="whitespace-nowrap text-[10px] font-semibold text-slate-500 opacity-0 transition group-hover:opacity-100">
                        {formatPKR(item.collection)}
                      </span>
                      <div
                        title={`${formatDate(item.date)}: ${formatPKR(item.collection)}`}
                        className="w-full max-w-12 rounded-t-lg bg-gradient-to-t from-blue-600 to-blue-400 transition-all duration-300 group-hover:from-blue-700 group-hover:to-blue-500"
                        style={{ height: `${height}%` }}
                      />
                      <span className="whitespace-nowrap text-[10px] text-slate-400">
                        {formatDate(item.date).replace(/, \d{4}$/, "")}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                No collection data for this period.
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl">
            <div className="mb-5">
              <h2 className="text-base font-bold text-slate-900">
                Service Performance
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Appointment demand and collection by service.
              </p>
            </div>

            {servicePerformance.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                      <th className="px-3 pb-3 font-semibold">Service</th>
                      <th className="px-3 pb-3 font-semibold">Appointments</th>
                      <th className="px-3 pb-3 font-semibold">Completed</th>
                      <th className="px-3 pb-3 text-right font-semibold">
                        Collection
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {servicePerformance.map((service, index) => (
                      <tr
                        key={`${service.serviceName}-${index}`}
                        className="border-b border-slate-50 last:border-0"
                      >
                        <td className="px-3 py-4 font-semibold text-slate-800">
                          {service.serviceName}
                        </td>
                        <td className="px-3 py-4 text-slate-600">
                          {service.appointmentCount}
                        </td>
                        <td className="px-3 py-4 text-slate-600">
                          {service.completedCount}
                        </td>
                        <td className="px-3 py-4 text-right font-semibold text-slate-800">
                          {formatPKR(service.collection)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-slate-400">
                No service data available.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Appointment Collection History
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Showing 15 records per page. Use filters to find older or
                  specific records.
                </p>
              </div>
              <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
                {filteredAppointments.length} Matching Records
              </span>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-500 xl:col-span-1">
                Search patient / phone / token / service
                <input
                  type="search"
                  value={historySearch}
                  onChange={(event) => {
  setHistorySearch(event.target.value);
  setCurrentPage(1);
}}
                  placeholder="Search history..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-500">
                Appointment Status
                <select
                  value={statusFilter}
                  onChange={(event) => {
  setStatusFilter(event.target.value);
  setCurrentPage(1);
}}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                >
                  <option value="all">All statuses</option>
                  <option value="pending_confirmation">
                    Pending confirmation
                  </option>
                  <option value="waiting">Waiting</option>
                  <option value="called">Called</option>
                  <option value="in_service">In service</option>
                  <option value="completed">Completed</option>
                  <option value="skipped">Legacy skipped</option>
                  <option value="no_show">No Show</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-500">
                Booking Source
                <select
                  value={bookingFilter}
                  onChange={(event) => {
  setBookingFilter(event.target.value);
  setCurrentPage(1);
}}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                >
                  <option value="all">All bookings</option>
                  <option value="online">Online</option>
                  <option value="walkin">Walk-in</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-500">
                Payment Status
                <select
                  value={paymentFilter}
                  onChange={(event) => {
  setPaymentFilter(event.target.value);
  setCurrentPage(1);
}}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                >
                  <option value="all">All payments</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                </select>
              </label>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                {appointments.length} records loaded for the selected date
                range.
              </p>
              <button
                type="button"
                onClick={resetHistoryFilters}
                className="text-xs font-semibold text-blue-600 transition hover:text-blue-800"
              >
                Clear history filters
              </button>
            </div>

            {paginatedAppointments.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1180px] table-auto text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                        <th className="whitespace-nowrap px-3 pb-3 font-semibold">
                          Token
                        </th>
                        <th className="whitespace-nowrap px-3 pb-3 font-semibold">
                          Patient
                        </th>
                        <th className="whitespace-nowrap px-3 pb-3 font-semibold">
                          Service
                        </th>
                        <th className="whitespace-nowrap px-3 pb-3 font-semibold">
                          Date
                        </th>
                        <th className="whitespace-nowrap px-3 pb-3 font-semibold">
                          Status
                        </th>
                        <th className="whitespace-nowrap px-3 pb-3 text-right font-semibold">
                          Fee
                        </th>
                        <th className="whitespace-nowrap px-3 pb-3 font-semibold">
                          Booking
                        </th>
                        <th className="whitespace-nowrap px-3 pb-3 font-semibold">
                          Payment
                        </th>
                        <th className="whitespace-nowrap px-3 pb-3 font-semibold">
                          Paid At
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedAppointments.map((item) => (
                        <tr
                          key={item.id}
                          className="border-b border-slate-50 transition hover:bg-slate-50/70 last:border-0"
                        >
                          <td className="whitespace-nowrap px-3 py-4 font-bold text-blue-600">
                            #{item.token_number}
                          </td>
                          <td className="min-w-[170px] px-3 py-4">
                            <p className="font-semibold text-slate-800">
                              {item.patient_name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-400">
                              {item.patient_phone}
                            </p>
                          </td>
                          <td className="min-w-[150px] px-3 py-4 text-slate-600">
                            {item.serviceName || "General Consultation"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                            {formatDate(item.token_date)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(item.status)}`}
                            >
                              {statusLabel(item.status)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-right font-semibold text-slate-800">
                            {formatPKR(item.fee)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 capitalize text-slate-600">
                            {item.booking_source || "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                item.payment_status === "paid"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-orange-50 text-orange-700"
                              }`}
                            >
                              {item.payment_status === "paid"
                                ? "Paid"
                                : "Pending"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                            {formatDateTime(item.paid_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-500">
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(
                      safePage * PAGE_SIZE,
                      filteredAppointments.length,
                    )}{" "}
                    of {filteredAppointments.length} matching records
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                     onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                      disabled={safePage === 1}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="min-w-[76px] text-center text-sm font-semibold text-slate-700">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage((page) => Math.min(totalPages, page + 1))
                      }
                      disabled={safePage === totalPages}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <p className="py-8 text-center text-sm text-slate-400">
                No appointments match the selected filters.
              </p>
            )}
          </section>
        </>
      ) : !loading && !error ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No report data available.
        </div>
      ) : null}
    </div>
  );
}
