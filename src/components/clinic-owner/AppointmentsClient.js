"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";

const inputClass =
  "w-full rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-sm text-[#183153] outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(37,99,235,0.2)] transition hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-[0_9px_22px_rgba(37,99,235,0.25)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-blue-100 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

const today = () => {
  const date = new Date();
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
};

function getList(result, key) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.[key])) return result[key];
  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result?.data?.[key])) return result.data[key];
  if (Array.isArray(result?.results)) return result.results;
  return [];
}

function getValue(item, camel, snake, fallback = "") {
  return item?.[camel] ?? item?.[snake] ?? fallback;
}

function normalizeAppointment(item) {
  return {
    ...item,
    id: item.id,
    serviceId: getValue(item, "serviceId", "service_id", ""),
    tokenNumber: getValue(item, "tokenNumber", "token_number", "—"),
    patientName: getValue(item, "patientName", "patient_name"),
    patientPhone: getValue(item, "patientPhone", "patient_phone"),
    patientEmail: getValue(item, "patientEmail", "patient_email"),
    serviceName: getValue(
      item,
      "serviceNameSnapshot",
      "service_name_snapshot",
      getValue(item, "serviceName", "service_name", "General Consultation"),
    ),
    consultationFee: getValue(
      item,
      "consultationFee",
      "consultation_fee",
      "0.00",
    ),
    consultationDate: getValue(item, "tokenDate", "token_date"),
    consultationTime: getValue(item, "consultationTime", "consultation_time"),
    showInReception: Boolean(
      Number(getValue(item, "showInReception", "show_in_reception", 1)),
    ),
    publicTokenId: getValue(item, "publicTokenId", "public_token_id"),
    bookingSource: getValue(item, "bookingSource", "booking_source", "walkin"),
    status: item.status || "waiting",
    paymentStatus: getValue(item, "paymentStatus", "payment_status", "paid"),
    paidAt: getValue(item, "paidAt", "paid_at", null),
    confirmedAt: getValue(item, "confirmedAt", "confirmed_at", null),
  };
}

function normalizeService(item) {
  return {
    id: item.id,
    name: item.name,
    fee: getValue(item, "consultationFee", "consultation_fee", "0"),
    duration: getValue(item, "durationMinutes", "duration_minutes", 10),
    active: Boolean(Number(getValue(item, "isActive", "is_active", 1))),
  };
}

async function fetchAppointments({ dateFilter, statusFilter, search }, signal) {
  const params = new URLSearchParams();
  if (dateFilter) params.set("date", dateFilter);
  if (statusFilter !== "all") params.set("status", statusFilter);
  if (search.trim()) params.set("search", search.trim());

  const response = await fetch(
    `/api/clinic-owner/appointments?${params.toString()}`,
    { credentials: "same-origin", cache: "no-store", signal },
  );

  const result = await response.json();

  if (!response.ok || result.success === false) {
    throw new Error(result.message || "Unable to load appointments.");
  }

  return getList(result, "appointments").map(normalizeAppointment);
}

async function fetchServices(signal) {
  const response = await fetch("/api/clinic-owner/services", {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  const result = await response.json();

  if (!response.ok || result.success === false) {
    throw new Error(result.message || "Unable to load services.");
  }

  return getList(result, "services")
    .map(normalizeService)
    .filter((service) => service.active);
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatTime(value) {
  if (!value) return "—";
  const [hours, minutes] = String(value).slice(0, 5).split(":");
  const date = new Date();
  date.setHours(Number(hours), Number(minutes), 0, 0);
  return date.toLocaleTimeString("en-PK", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function statusStyle(status) {
  const styles = {
    waiting: "bg-amber-50 text-amber-700 border-amber-100",
    called: "bg-blue-50 text-blue-700 border-blue-100",
    in_service: "bg-violet-50 text-violet-700 border-violet-100",
    completed: "bg-emerald-50 text-emerald-700 border-emerald-100",
    skipped: "bg-orange-50 text-orange-700 border-orange-100",
    no_show: "bg-rose-50 text-rose-700 border-rose-100",
    cancelled: "bg-rose-50 text-rose-700 border-rose-100",
    pending_confirmation: "bg-orange-50 text-orange-700 border-orange-100",
  };

  return styles[status] || "bg-slate-50 text-slate-600 border-slate-100";
}

function statusLabel(status) {
  return String(status || "waiting")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Modal({ title, subtitle, onClose, children, wide = false }) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#10264a]/35 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={`my-auto w-full ${
          wide ? "max-w-2xl" : "max-w-lg"
        } overflow-hidden rounded-[26px] border border-white/80 bg-[#f9fbff] shadow-[0_25px_80px_rgba(20,50,100,0.2)]`}
      >
        <div className="flex items-start justify-between border-b border-blue-50 px-5 py-5 sm:px-7">
          <div>
            <h2 className="text-xl font-bold text-[#193253]">{title}</h2>
            {subtitle && (
              <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="grid h-9 w-9 place-items-center rounded-xl border border-blue-100 bg-white text-xl text-slate-500 transition hover:bg-blue-50 hover:text-blue-700"
          >
            ×
          </button>
        </div>
        <div className="max-h-[78vh] overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {children}
        </div>
      </section>
    </div>
  );
}

function Field({ label, children, required = false }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-[#334968]">
        {label} {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
    </label>
  );
}

export default function AppointmentsClient({ role }) {
  const isOwner = role === "owner";

  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  const [dateFilter, setDateFilter] = useState(today());
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [receiptSize, setReceiptSize] = useState("thermal");

  const [form, setForm] = useState({
    patientName: "",
    patientPhone: "",
    patientEmail: "",
    serviceId: "",
    consultationDate: today(),
    consultationTime: "",
    showInReception: true,
  });

const loadAppointments = useCallback(async () => {
    setLoading(true);
    setPageError("");

    try {
      setAppointments(
        await fetchAppointments({ dateFilter, statusFilter, search }),
      );
    } catch (error) {
      setPageError(error.message || "Unable to load appointments.");
    } finally {
      setLoading(false);
    }
  }, [dateFilter, statusFilter, search]);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      await Promise.resolve();
      setLoading(true);
      setPageError("");

      try {
        setAppointments(
          await fetchAppointments(
            { dateFilter, statusFilter, search },
            controller.signal,
          ),
        );
      } catch (error) {
        if (error.name !== "AbortError" && !controller.signal.aborted) {
          setPageError(error.message || "Unable to load appointments.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [dateFilter, statusFilter, search]);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      await Promise.resolve();
      setServicesLoading(true);

      try {
        setServices(await fetchServices(controller.signal));
      } catch (error) {
        if (error.name !== "AbortError" && !controller.signal.aborted) {
          setPageError(error.message || "Unable to load services.");
        }
      } finally {
        if (!controller.signal.aborted) setServicesLoading(false);
      }
    })();

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const stats = useMemo(() => {
    const total = appointments.length;
    const waiting = appointments.filter(
      (item) => item.status === "waiting",
    ).length;
    const serving = appointments.filter((item) =>
      ["called", "in_service"].includes(item.status),
    ).length;
    const completed = appointments.filter(
      (item) => item.status === "completed",
    ).length;

    return { total, waiting, serving, completed };
  }, [appointments]);

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function openCreateModal() {
    setEditing(null);
    setForm({
      patientName: "",
      patientPhone: "",
      patientEmail: "",
      serviceId: "",
      consultationDate: dateFilter || today(),
      consultationTime: "",
      showInReception: true,
    });
    setModalOpen(true);
  }

  function openEditModal(appointment) {
    setEditing(appointment);
    setForm({
      patientName: appointment.patientName || "",
      patientPhone: appointment.patientPhone || "",
      patientEmail: appointment.patientEmail || "",
      serviceId: String(appointment.serviceId || ""),
      consultationDate: String(appointment.consultationDate || "").slice(0, 10),
      consultationTime: String(appointment.consultationTime || "").slice(0, 5),
      showInReception: appointment.showInReception,
    });
    setModalOpen(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setPageError("");

    try {
      
const payload = {
  patientName: form.patientName.trim(),
  patientPhone: form.patientPhone.trim(),
  patientEmail: form.patientEmail.trim(),
  serviceId: String(form.serviceId),
  consultationDate: form.consultationDate,
  consultationTime: form.consultationTime,
  ...(editing ? { showInReception: form.showInReception } : {}),
};


      const response = await fetch(
        editing
          ? `/api/clinic-owner/appointments/${editing.id}`
          : "/api/clinic-owner/appointments",
        {
          method: editing ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editing
              ? payload
              : { ...payload, idempotencyKey: crypto.randomUUID() },
          ),
        },
      );

      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to save appointment.");
      }

      setModalOpen(false);
      setNotice(
        editing
          ? "Appointment updated successfully."
          : "Appointment created successfully.",
      );
      await loadAppointments();
    } catch (error) {
      setPageError(error.message || "Unable to save appointment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmOnline(appointment) {
    const confirmed = window.confirm(
      `Confirm arrival and payment for ${appointment.patientName} (Token #${appointment.tokenNumber})?`,
    );

    if (!confirmed) return;

    setPageError("");

    try {
      const response = await fetch(
        `/api/clinic-owner/appointments/${appointment.id}/confirm`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            Accept: "application/json",
          },
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to confirm online appointment.",
        );
      }

      setNotice("Payment recorded and appointment moved to Live Queue.");
      await loadAppointments();
    } catch (error) {
      setPageError(error.message || "Unable to confirm online appointment.");
    }
  }

  async function handleDelete(appointment) {
    const confirmed = window.confirm(
      `Delete the appointment for ${appointment.patientName}?`,
    );
    if (!confirmed) return;

    try {
      const response = await fetch(
        `/api/clinic-owner/appointments/${appointment.id}`,
        {
          method: "DELETE",
          credentials: "same-origin",
        },
      );
      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to delete appointment.");
      }

      setNotice("Appointment deleted successfully.");
      await loadAppointments();
    } catch (error) {
      setPageError(error.message || "Unable to delete appointment.");
    }
  }

  async function handleVisibility(appointment) {
    try {
      const response = await fetch(
        `/api/clinic-owner/appointments/${appointment.id}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            showInReception: !appointment.showInReception,
          }),
        },
      );
      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to update visibility.");
      }

      setNotice(
        appointment.showInReception
          ? "Hidden from reception appointments."
          : "Visible in reception appointments.",
      );
      await loadAppointments();
    } catch (error) {
      setPageError(error.message || "Unable to update visibility.");
    }
  }

  function printReceipt(appointment) {
    setSelectedReceipt(appointment);
    window.setTimeout(() => window.print(), 150);
  }

  return (
    <div className="space-y-6 pb-10">
      <style jsx global>{`
        @media print {
          @page {
            margin: 8mm;
          }
          body {
            background: #fff !important;
          }
          body * {
            visibility: hidden !important;
          }
          .appointment-print,
          .appointment-print * {
            visibility: visible !important;
          }
          .appointment-print {
            position: absolute !important;
            inset: 0 auto auto 0 !important;
            display: block !important;
            margin: 0 auto !important;
            color: #111827 !important;
            background: #fff !important;
            box-shadow: none !important;
          }
          .appointment-print.thermal {
            width: 72mm !important;
            padding: 3mm !important;
          }
          .appointment-print.a4 {
            width: 180mm !important;
            padding: 12mm !important;
          }
        }
      `}</style>

      {/* Page heading */}
      <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <span className="text-[10px] font-bold tracking-[0.22em] text-blue-600">
            CLINIC OPERATIONS
          </span>
          <h2 className="mt-2 text-[28px] font-bold tracking-tight text-[#1b3153] sm:text-[32px]">
            Appointments
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Create appointments, manage patient details and print token
            receipts.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className={primaryButton}
        >
          <span className="text-lg leading-none">＋</span>
          Add appointment
        </button>
      </section>

      {/* Feedback */}
      {pageError && (
        <div className="flex items-start justify-between gap-4 rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span>{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          <span>✓ {notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss message"
          >
            ×
          </button>
        </div>
      )}

      {/* Summary cards */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-5">
        {[
          {
            label: "Total appointments",
            value: stats.total,
            symbol: "▦",
            tint: "bg-blue-50 text-blue-600",
          },
          {
            label: "Waiting",
            value: stats.waiting,
            symbol: "◷",
            tint: "bg-amber-50 text-amber-600",
          },
          {
            label: "In progress",
            value: stats.serving,
            symbol: "◎",
            tint: "bg-violet-50 text-violet-600",
          },
          {
            label: "Completed",
            value: stats.completed,
            symbol: "✓",
            tint: "bg-emerald-50 text-emerald-600",
          },
        ].map((stat) => (
          <article
            key={stat.label}
            className="rounded-[22px] border border-white/90 bg-white/65 p-4 shadow-[0_10px_32px_rgba(35,75,140,0.055)] backdrop-blur-xl transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_15px_35px_rgba(35,75,140,0.09)] sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 sm:text-sm">
                {stat.label}
              </span>
              <span
                className={`grid h-9 w-9 place-items-center rounded-xl text-lg ${stat.tint}`}
              >
                {stat.symbol}
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold tracking-tight text-[#1b3153]">
              {loading ? "—" : stat.value}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">For selected date</p>
          </article>
        ))}
      </section>

      {/* Filters */}
      <section className="rounded-[22px] border border-white/90 bg-white/65 p-4 shadow-[0_10px_32px_rgba(35,75,140,0.055)] backdrop-blur-xl sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(220px,1fr)_190px_190px_auto]">
          <label className="relative">
            <span className="sr-only">Search appointments</span>
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
              ⌕
            </span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search patient name or phone..."
              className={`${inputClass} pl-10`}
            />
          </label>

          <label>
            <span className="sr-only">Filter by date</span>
            <input
              type="date"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              className={inputClass}
            />
          </label>

          <label>
            <span className="sr-only">Filter by status</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className={inputClass}
            >
              <option value="all">All statuses</option>
              <option value="waiting">Waiting</option>
              <option value="called">Called</option>
              <option value="in_service">In service</option>
              <option value="completed">Completed</option>
              <option value="skipped">Legacy skipped</option>
              <option value="no_show">No Show</option>
              <option value="cancelled">Cancelled</option>
              <option value="pending_confirmation">Pending confirmation</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setDateFilter(today());
            }}
            className={secondaryButton}
          >
            Reset filters
          </button>
        </div>
      </section>

      {/* Appointment table */}
      <section className="overflow-hidden rounded-[24px] border border-white/90 bg-white/70 shadow-[0_12px_38px_rgba(35,75,140,0.065)] backdrop-blur-xl">
        <div className="flex flex-col justify-between gap-2 border-b border-blue-50 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h3 className="font-bold text-[#1b3153]">Appointment records</h3>
            <p className="mt-1 text-xs text-slate-400">
              Patient bookings and their generated tokens
            </p>
          </div>
          <button
            type="button"
            onClick={loadAppointments}
            className={secondaryButton}
          >
            ↻ Refresh
          </button>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-[66px] animate-pulse rounded-xl bg-blue-50/80"
              />
            ))}
          </div>
        ) : appointments.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-16 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-blue-50 text-3xl text-blue-500">
              ▦
            </span>
            <h3 className="mt-4 font-bold text-[#1b3153]">
              No appointments found
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
              There are no appointments matching these filters. Add a new
              appointment to get started.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className={`${primaryButton} mt-5`}
            >
              ＋ Add appointment
            </button>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[900px] text-left">
                <thead className="bg-blue-50/55 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-4">Token</th>
                    <th className="px-4 py-4">Patient</th>
                    <th className="px-4 py-4">Service</th>
                    <th className="px-4 py-4">Date & time</th>
                    <th className="px-4 py-4">Status</th>
                    <th className="px-4 py-4">Reception</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-50">
                  {appointments.map((appointment) => (
                    <tr
                      key={appointment.id}
                      className="transition hover:bg-blue-50/35"
                    >
                      <td className="px-6 py-4">
                        <span className="inline-flex min-w-12 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 font-bold text-blue-700">
                          {appointment.tokenNumber}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-semibold text-[#263d5e]">
                          {appointment.patientName}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {appointment.patientPhone}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm font-medium text-slate-600">
                          {appointment.serviceName}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          PKR{" "}
                          {Number(
                            appointment.consultationFee || 0,
                          ).toLocaleString("en-PK")}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm font-medium text-slate-600">
                          {formatDate(appointment.consultationDate)}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {formatTime(appointment.consultationTime)}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-semibold ${statusStyle(appointment.status)}`}
                        >
                          {statusLabel(appointment.status)}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        {appointment.showInReception ? (
                          <span className="text-xs font-semibold text-emerald-600">
                            ● Visible
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-slate-400">
                            ○ Hidden
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            title="Print receipt"
                            onClick={() => printReceipt(appointment)}
                            className="grid h-9 w-9 place-items-center rounded-xl border border-blue-100 bg-white text-blue-600 transition hover:border-blue-200 hover:bg-blue-50"
                          >
                            ⎙
                          </button>
                          {appointment.bookingSource === "online" &&
                            appointment.status === "pending_confirmation" &&
                            appointment.paymentStatus === "pending" && (
                              <button
                                type="button"
                                onClick={() => handleConfirmOnline(appointment)}
                                className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                              >
                                Confirm & collect
                              </button>
                            )}
                          {isOwner && appointment.status === "waiting" && (
                            <>
                              <button
                                type="button"
                                title="Edit appointment"
                                onClick={() => openEditModal(appointment)}
                                className="grid h-9 w-9 place-items-center rounded-xl border border-blue-100 bg-white text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"
                              >
                                ✎
                              </button>
                              <button
                                type="button"
                                title={
                                  appointment.showInReception
                                    ? "Hide from reception"
                                    : "Show in reception"
                                }
                                onClick={() => handleVisibility(appointment)}
                                className="grid h-9 w-9 place-items-center rounded-xl border border-blue-100 bg-white text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"
                              >
                                {appointment.showInReception ? "◉" : "◎"}
                              </button>
                              <button
                                type="button"
                                title="Delete appointment"
                                onClick={() => handleDelete(appointment)}
                                className="grid h-9 w-9 place-items-center rounded-xl border border-rose-100 bg-white text-rose-500 transition hover:bg-rose-50"
                              >
                                ×
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile/tablet cards */}
            <div className="grid gap-3 p-4 lg:hidden">
              {appointments.map((appointment) => (
                <article
                  key={appointment.id}
                  className="rounded-2xl border border-blue-100/80 bg-white/80 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-12 min-w-12 place-items-center rounded-xl bg-blue-50 px-2 text-lg font-bold text-blue-700">
                        {appointment.tokenNumber}
                      </span>
                      <div>
                        <h4 className="font-bold text-[#263d5e]">
                          {appointment.patientName}
                        </h4>
                        <p className="mt-1 text-xs text-slate-400">
                          {appointment.patientPhone}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusStyle(appointment.status)}`}
                    >
                      {statusLabel(appointment.status)}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-blue-50 pt-3 text-xs">
                    <div>
                      <p className="text-slate-400">Service</p>
                      <p className="mt-1 font-semibold text-slate-600">
                        {appointment.serviceName}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Consultation</p>
                      <p className="mt-1 font-semibold text-slate-600">
                        {formatDate(appointment.consultationDate)} ·{" "}
                        {formatTime(appointment.consultationTime)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-blue-50 pt-3">
                    <button
                      type="button"
                      onClick={() => printReceipt(appointment)}
                      className={secondaryButton}
                    >
                      ⎙ Print receipt
                    </button>

{isOwner && appointment.status === "waiting" && (
  <>
    <button
      type="button"
      onClick={() => openEditModal(appointment)}
      className={secondaryButton}
    >
      ✎ Edit
    </button>

    <button
      type="button"
      onClick={() => handleVisibility(appointment)}
      className={secondaryButton}
    >
      {appointment.showInReception
        ? "Hide from reception"
        : "Show in reception"}
    </button>

    <button
      type="button"
      onClick={() => handleDelete(appointment)}
      className="rounded-xl border border-rose-100 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
    >
      Delete
    </button>
  </>
)}

{appointment.bookingSource === "online" &&
  appointment.status === "pending_confirmation" &&
  appointment.paymentStatus === "pending" && (
    <button
      type="button"
      onClick={() => handleConfirmOnline(appointment)}
      className={primaryButton}
    >
      Confirm & collect
    </button>
  )}
                    
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Add / Edit appointment modal */}
      {modalOpen && (
        <Modal
          title={editing ? "Edit appointment" : "New appointment"}
          subtitle="Enter the patient's details to generate a clinic token."
          onClose={() => !saving && setModalOpen(false)}
          wide
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Patient name" required>
                <input
                  required
                  maxLength={120}
                  value={form.patientName}
                  onChange={(event) =>
                    updateForm("patientName", event.target.value)
                  }
                  placeholder="Enter patient's full name"
                  className={inputClass}
                />
              </Field>
              <Field label="Phone number" required>
                <input
                  required
                  maxLength={30}
                  value={form.patientPhone}
                  onChange={(event) =>
                    updateForm("patientPhone", event.target.value)
                  }
                  placeholder="03XX XXXXXXX"
                  className={inputClass}
                />
              </Field>
              <Field label="Email address">
                <input
                  type="email"
                  maxLength={254}
                  value={form.patientEmail}
                  onChange={(event) =>
                    updateForm("patientEmail", event.target.value)
                  }
                  placeholder="Optional email address"
                  className={inputClass}
                />
              </Field>
              <Field label="Service" required>
                <select
                  required
                  value={form.serviceId}
                  onChange={(event) =>
                    updateForm("serviceId", event.target.value)
                  }
                  className={inputClass}
                  disabled={servicesLoading}
                >
                  <option value="">
                    {servicesLoading
                      ? "Loading services..."
                      : "Select a service"}
                  </option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name} · PKR{" "}
                      {Number(service.fee || 0).toLocaleString("en-PK")}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Consultation date" required>
                <input
                  required
                  type="date"
                  min={today()}
                  value={form.consultationDate}
                  onChange={(event) =>
                    updateForm("consultationDate", event.target.value)
                  }
                  className={inputClass}
                />
              </Field>
              <Field label="Consultation time">
                <input
                  type="time"
                  value={form.consultationTime}
                  onChange={(event) =>
                    updateForm("consultationTime", event.target.value)
                  }
                  className={inputClass}
                />
              </Field>
            </div>

            {isOwner && (
              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                <span>
                  <span className="block text-sm font-semibold text-[#334968]">
                    Show in reception appointments
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">
                    This only controls the reception appointment list. It does
                    not remove the token from Live Queue.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={form.showInReception}
                  onChange={(event) =>
                    updateForm("showInReception", event.target.checked)
                  }
                  className="h-5 w-5 accent-blue-600"
                />
              </label>
            )}

            {services.length === 0 && !servicesLoading && (
              <p className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                No active services are available. Add or activate a service in
                Services Management first.
              </p>
            )}

            <div className="flex flex-col-reverse justify-end gap-3 border-t border-blue-50 pt-5 sm:flex-row">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className={secondaryButton}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || services.length === 0}
                className={primaryButton}
              >
                {saving
                  ? "Saving..."
                  : editing
                    ? "Save changes"
                    : "Create appointment"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Receipt preview */}
      {selectedReceipt && (
        <Modal
          title="Appointment receipt"
          subtitle="Choose your paper layout, then print or save as PDF."
          onClose={() => setSelectedReceipt(null)}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-blue-100 bg-blue-50/70 p-1">
              {["thermal", "a4"].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setReceiptSize(size)}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                    receiptSize === size
                      ? "bg-blue-600 text-white shadow"
                      : "text-slate-500 hover:text-blue-700"
                  }`}
                >
                  {size === "thermal" ? "Thermal" : "A4"}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className={primaryButton}
            >
              ⎙ Print
            </button>
          </div>

          <div className="rounded-xl border border-blue-100 bg-white p-4">
            <Receipt appointment={selectedReceipt} size={receiptSize} />
          </div>
        </Modal>
      )}

      {/* Print-only receipt */}
      {selectedReceipt && (
        <div className={`appointment-print ${receiptSize} hidden`}>
          <Receipt appointment={selectedReceipt} size={receiptSize} />
        </div>
      )}
    </div>
  );
}

function Receipt({ appointment, size }) {
  return (
    <div
      className={`mx-auto text-slate-900 ${size === "thermal" ? "max-w-[280px]" : "max-w-2xl"}`}
    >
      <div className="border-b-2 border-dashed border-slate-300 pb-4 text-center">
        <div className="mb-3 flex justify-center">
          <Image
            src="/brand/Queuely-logo.png"
            alt="Queuely"
            width={145}
            height={48}
            className="h-auto w-[125px] object-contain"
          />
        </div>
        <p className="text-[10px] font-semibold tracking-[0.2em] text-slate-500">
          CLINIC APPOINTMENT RECEIPT
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Skip the queue, not the doctor.
        </p>
      </div>

      <div className="py-5 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">
          Your token number
        </p>
        <p className="mt-1 text-5xl font-black tracking-tight text-blue-700">
          {appointment.tokenNumber}
        </p>
        <span className="mt-2 inline-block rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase text-blue-700">
          {statusLabel(appointment.status)}
        </span>
      </div>

      <div className="space-y-3 border-y border-dashed border-slate-300 py-4 text-sm">
        <ReceiptLine label="Patient" value={appointment.patientName} />
        <ReceiptLine label="Phone" value={appointment.patientPhone} />
        <ReceiptLine label="Service" value={appointment.serviceName} />
        <ReceiptLine
          label="Date"
          value={formatDate(appointment.consultationDate)}
        />
        <ReceiptLine
          label="Time"
          value={formatTime(appointment.consultationTime)}
        />
        <ReceiptLine
          label="Consultation fee"
          value={`PKR ${Number(appointment.consultationFee || 0).toLocaleString("en-PK")}`}
        />
        <ReceiptLine
          label="Booking type"
          value={
            appointment.bookingSource === "walkin"
              ? "Clinic / Walk-in"
              : "Online"
          }
        />
      </div>

      <div className="py-4 text-center">
        <p className="text-xs font-semibold text-slate-800">
          Thank you for choosing our clinic.
        </p>
        <p className="mt-2 text-[10px] leading-5 text-slate-500">
          Please keep this receipt and wait for your token to be called.
        </p>
        {appointment.publicTokenId ? (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-left">
            <p className="text-[9px] font-bold uppercase tracking-wider text-blue-700">
              Private Token Tracking Code
            </p>
            <p className="mt-2 break-all font-mono text-[10px] leading-5 text-slate-700">
              {appointment.publicTokenId}
            </p>
            <p className="mt-2 text-[9px] leading-4 text-slate-500">
              Keep this code private. Enter it on the clinic&apos;s Queuely Track Your Token page to check live status.
            </p>
          </div>
        ) : (
          <p className="mt-3 text-[9px] text-slate-400">
            Appointment #{appointment.id}
          </p>
        )}
        <p className="mt-3 text-[9px] text-slate-400">
          Powered by Queuely
        </p>
      </div>
    </div>
  );
}

function ReceiptLine({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="max-w-[62%] break-words text-right text-xs font-semibold text-slate-800">
        {value || "—"}
      </span>
    </div>
  );
}
