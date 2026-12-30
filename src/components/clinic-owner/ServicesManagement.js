"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const EMPTY_FORM = {
  name: "",
  description: "",
  consultationFee: "0",
  durationMinutes: "10",
};

function formatFee(value) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

async function fetchServices(signal) {
  const response = await fetch("/api/clinic-owner/services", {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal,
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to load services.");
  }

  return Array.isArray(result.services) ? result.services : [];
}

function ServiceModal({ service, onClose, onSave, saving }) {
  const [form, setForm] = useState(() =>
    service
      ? {
          name: service.name || "",
          description: service.description || "",
          consultationFee: String(service.consultation_fee ?? 0),
          durationMinutes: String(service.duration_minutes ?? 10),
        }
      : EMPTY_FORM,
  );

  const [error, setError] = useState("");

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const fee = Number(form.consultationFee);
    const duration = Number(form.durationMinutes);

    if (!Number.isFinite(fee) || fee < 0 || fee > 99999999.99) {
      setError("Please enter a valid consultation fee.");
      return;
    }

    if (Math.round(fee * 100) !== fee * 100) {
      setError("Fee can have at most 2 decimal places.");
      return;
    }

    if (!Number.isInteger(duration) || duration < 1 || duration > 480) {
      setError("Duration must be between 1 and 480 minutes.");
      return;
    }

    const result = await onSave({
      name: form.name.trim(),
      description: form.description.trim(),
      consultationFee: fee,
      durationMinutes: duration,
    });

    if (!result.success) {
      setError(result.message || "Unable to save service.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-[#142b4b]/35 p-4 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="service-modal-title"
        className="my-auto w-full max-w-xl overflow-hidden rounded-[24px] border border-white/90 bg-white/90 shadow-[0_25px_80px_rgba(29,78,216,.18)] backdrop-blur-2xl animate-[qoPageEnter_.35s_ease_both]"
      >
        <div className="border-b border-blue-100/80 bg-gradient-to-r from-blue-50/90 to-white/90 px-6 py-5 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-[9px] font-extrabold tracking-[2px] text-blue-500">
                CLINIC SERVICES
              </span>
              <h2
                id="service-modal-title"
                className="mt-2 text-xl font-extrabold tracking-tight text-[#18365c]"
              >
                {service ? "Edit service" : "Add new service"}
              </h2>
              <p className="mt-1 text-xs text-[#71839b]">
                Configure the details of your clinic service.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Close dialog"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-blue-100 bg-white/90 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50"
            >
              ×
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6 sm:p-7">
          <div>
            <label
              htmlFor="service-name"
              className="mb-2 block text-xs font-bold text-[#38516f]"
            >
              Service name <span className="text-blue-600">*</span>
            </label>
            <input
              id="service-name"
              name="name"
              value={form.name}
              onChange={handleChange}
              required
              minLength={2}
              maxLength={100}
              placeholder="e.g. General Consultation"
              className="w-full rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-sm text-[#18365c] outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100/70"
            />
          </div>

          <div>
            <label
              htmlFor="service-description"
              className="mb-2 block text-xs font-bold text-[#38516f]"
            >
              Description
              <span className="ml-1 font-normal text-slate-400">
                (Optional)
              </span>
            </label>
            <textarea
              id="service-description"
              name="description"
              value={form.description}
              onChange={handleChange}
              maxLength={500}
              rows={3}
              placeholder="Briefly describe this service..."
              className="w-full resize-y rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-sm text-[#18365c] outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100/70"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="service-fee"
                className="mb-2 block text-xs font-bold text-[#38516f]"
              >
                Consultation fee (PKR)
              </label>
              <input
                id="service-fee"
                name="consultationFee"
                type="number"
                min="0"
                max="99999999.99"
                step="0.01"
                required
                value={form.consultationFee}
                onChange={handleChange}
                className="w-full rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-sm text-[#18365c] outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100/70"
              />
            </div>

            <div>
              <label
                htmlFor="service-duration"
                className="mb-2 block text-xs font-bold text-[#38516f]"
              >
                Duration (minutes)
              </label>
              <input
                id="service-duration"
                name="durationMinutes"
                type="number"
                min="1"
                max="480"
                step="1"
                required
                value={form.durationMinutes}
                onChange={handleChange}
                className="w-full rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-sm text-[#18365c] outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100/70"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-100 bg-red-50/90 px-4 py-3 text-xs font-medium text-red-600"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-blue-50 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-blue-100 bg-white px-5 py-3 text-xs font-bold text-[#647995] transition hover:bg-blue-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-3 text-xs font-extrabold text-white shadow-[0_7px_18px_rgba(37,99,235,.2)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(37,99,235,.28)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : service
                  ? "Save changes"
                  : "Create service"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}


function ServiceCard({ service, onEdit, onToggle, onDelete, busy }) {
  const active = Number(service.is_active) === 1;

  return (
    <article className="group flex min-w-0 flex-col rounded-[24px] border border-white/85 bg-white/65 p-5 shadow-[0_10px_35px_rgba(35,75,140,0.06)] backdrop-blur-2xl transition duration-300 hover:-translate-y-1 hover:bg-white/80 hover:shadow-[0_16px_40px_rgba(35,75,140,0.10)] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-2xl border border-blue-100/80 bg-blue-50/80 text-lg text-blue-600">
          ✚
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold ${
            active
              ? "border-emerald-100 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-slate-50 text-slate-500"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-slate-400"}`}
          />
          {active ? "ACTIVE" : "INACTIVE"}
        </span>
      </div>

      <div className="mt-5 min-w-0">
        <span className="text-[9px] font-extrabold tracking-[1.8px] text-blue-500">
          CLINIC SERVICE
        </span>
        <h3 className="mt-2 break-words text-lg font-extrabold tracking-tight text-[#1b3155]">
          {service.name}
        </h3>
        <p className="mt-2 min-h-[40px] break-words text-xs leading-6 text-slate-500">
          {service.description || "No description has been added."}
        </p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-blue-100/70 bg-gradient-to-br from-blue-50/80 to-white/80 p-3.5">
          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
            Consultation fee
          </span>
          <p className="mt-2 break-words text-base font-extrabold text-[#1b3155]">
            {formatFee(service.consultation_fee)}
          </p>
        </div>

        <div className="rounded-2xl border border-blue-100/70 bg-gradient-to-br from-blue-50/80 to-white/80 p-3.5">
          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
            Duration
          </span>
          <p className="mt-2 text-base font-extrabold text-[#1b3155]">
            {service.duration_minutes} min
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-blue-100/70 pt-4">
        <button
          type="button"
          disabled={busy}
          onClick={() => onToggle(service)}
          className="rounded-xl px-3 py-2 text-[11px] font-bold text-blue-600 transition hover:bg-blue-50 disabled:opacity-50"
        >
          {active ? "Deactivate" : "Activate"}
        </button>

        <div className="flex gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(service)}
            className="rounded-xl px-3 py-2 text-[11px] font-bold text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
          >
            Edit
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(service)}
            className="rounded-xl px-3 py-2 text-[11px] font-bold text-red-500 transition hover:bg-red-50 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}


export default function ServicesManagement() {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [modalService, setModalService] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [message, setMessage] = useState(null);
  const [loadError, setLoadError] = useState("");

const loadServices = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      setServices(await fetchServices());
    } catch (error) {
      setLoadError(error.message || "Unable to load services.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      await Promise.resolve();
      setLoading(true);
      setLoadError("");

      try {
        setServices(await fetchServices(controller.signal));
      } catch (error) {
        if (error.name !== "AbortError" && !controller.signal.aborted) {
          setLoadError(error.message || "Unable to load services.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!message) return undefined;

    const timer = window.setTimeout(() => setMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const filteredServices = useMemo(() => {
    const query = search.trim().toLowerCase();

    return services.filter((service) => {
      const matchesSearch =
        !query ||
        service.name.toLowerCase().includes(query) ||
        (service.description || "").toLowerCase().includes(query);

      const active = Number(service.is_active) === 1;

      const matchesFilter =
        filter === "all" ||
        (filter === "active" && active) ||
        (filter === "inactive" && !active);

      return matchesSearch && matchesFilter;
    });
  }, [services, search, filter]);

  const stats = useMemo(
    () => ({
      total: services.length,
      active: services.filter((item) => Number(item.is_active) === 1).length,
      inactive: services.filter((item) => Number(item.is_active) !== 1).length,
    }),
    [services],
  );

  async function saveService(form) {
    setSaving(true);

    try {
      const editing = Boolean(modalService);

      const url = editing
        ? `/api/clinic-owner/services/${modalService.id}`
        : "/api/clinic-owner/services";

      const payload = editing
        ? { ...form, isActive: Number(modalService.is_active) === 1 }
        : form;

      const response = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        return {
          success: false,
          message: result.message || "Unable to save service.",
        };
      }

      setModalOpen(false);
      setModalService(null);
      setMessage({
        type: "success",
        text: result.message || "Service saved successfully.",
      });

      await loadServices();
      return { success: true };
    } catch {
      return {
        success: false,
        message: "Network error. Please try again.",
      };
    } finally {
      setSaving(false);
    }
  }

  async function toggleService(service) {
    const nextActive = Number(service.is_active) !== 1;
    setBusyId(service.id);

    try {
      const response = await fetch(`/api/clinic-owner/services/${service.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: service.name,
          description: service.description || "",
          consultationFee: Number(service.consultation_fee),
          durationMinutes: Number(service.duration_minutes),
          isActive: nextActive,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to update service.");
      }

      setMessage({ type: "success", text: result.message });
      await loadServices();
    } catch (error) {
      setMessage({
        type: "error",
        text: error.message || "Unable to update service.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteService(service) {
    const confirmed = window.confirm(
      `Delete "${service.name}" permanently? This action cannot be undone.`,
    );

    if (!confirmed) return;

    setBusyId(service.id);

    try {
      const response = await fetch(`/api/clinic-owner/services/${service.id}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete service.");
      }

      setMessage({ type: "success", text: result.message });
      await loadServices();
    } catch (error) {
      setMessage({
        type: "error",
        text: error.message || "Unable to delete service.",
      });
    } finally {
      setBusyId(null);
    }
  }

 
return (
  <div className="w-full min-w-0 space-y-6">
    {/* Page heading */}
    <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
      <div>
        <span className="text-[9px] font-extrabold tracking-[2px] text-blue-500">
          CLINIC OPERATIONS
        </span>
        <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1b3155]">
          Services Management
        </h2>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Manage your clinic services, consultation fees and durations.
        </p>
      </div>

      <button
        type="button"
        onClick={() => {
          setModalService(null);
          setModalOpen(true);
        }}
        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3 text-xs font-extrabold text-white shadow-[0_7px_20px_rgba(37,99,235,.2)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_25px_rgba(37,99,235,.25)]"
      >
        <span className="text-lg leading-none">+</span>
        Add service
      </button>
    </section>

    {/* Statistics */}
    <section className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {[
        {
          label: "Total Services",
          value: stats.total,
          description: "Services registered in your clinic",
          icon: "✚",
          tone: "blue",
        },
        {
          label: "Active Services",
          value: stats.active,
          description: "Available for appointment booking",
          icon: "✓",
          tone: "green",
        },
        {
          label: "Inactive Services",
          value: stats.inactive,
          description: "Currently unavailable services",
          icon: "◷",
          tone: "amber",
        },
      ].map((item) => (
        <article
          key={item.label}
          className="min-w-0 rounded-[22px] border border-white/85 bg-white/65 p-5 shadow-[0_10px_35px_rgba(35,75,140,0.06)] backdrop-blur-2xl transition duration-300 hover:-translate-y-0.5 hover:bg-white/80 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-500">
              {item.label}
            </span>

            <span
              className={`grid h-10 w-10 place-items-center rounded-xl border text-base ${
                item.tone === "green"
                  ? "border-emerald-100 bg-emerald-50/80 text-emerald-600"
                  : item.tone === "amber"
                    ? "border-amber-100 bg-amber-50/80 text-amber-600"
                    : "border-blue-100 bg-blue-50/80 text-blue-600"
              }`}
            >
              {item.icon}
            </span>
          </div>

          <h3 className="mt-5 text-[30px] font-extrabold tracking-tight text-[#1b3155]">
            {loading ? "—" : item.value}
          </h3>

          <p className="mt-1 text-[10px] text-slate-400">{item.description}</p>
        </article>
      ))}
    </section>

    {/* Search and filters */}
    <section className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-white/85 bg-white/65 p-4 shadow-[0_10px_35px_rgba(35,75,140,0.05)] backdrop-blur-2xl sm:flex-row sm:items-center sm:p-5">
      <div className="relative min-w-0 flex-1">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-slate-400">
          ⌕
        </span>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search clinic services..."
          aria-label="Search clinic services"
          className="w-full rounded-xl border border-blue-100 bg-white/85 py-3 pl-10 pr-4 text-xs text-[#18365c] outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { label: "All", value: "all" },
          { label: "Active", value: "active" },
          { label: "Inactive", value: "inactive" },
        ].map((item) => (
          <button
            type="button"
            key={item.value}
            onClick={() => setFilter(item.value)}
            className={`rounded-xl px-4 py-3 text-[10px] font-bold transition ${
              filter === item.value
                ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                : "border border-blue-100 bg-white/80 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </section>

    {/* Notifications */}
    {message && (
      <div
        role="status"
        className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
          message.type === "error"
            ? "border-red-100 bg-red-50/90 text-red-600"
            : "border-emerald-100 bg-emerald-50/90 text-emerald-700"
        }`}
      >
        <span>{message.text}</span>
        <button
          type="button"
          onClick={() => setMessage(null)}
          aria-label="Dismiss message"
          className="font-bold"
        >
          ×
        </button>
      </div>
    )}

    {/* Loading error */}
    {loadError && (
      <section className="rounded-[22px] border border-red-100 bg-white/70 p-6 shadow-sm">
        <h3 className="text-sm font-extrabold text-red-600">
          Unable to load services
        </h3>
        <p className="mt-2 text-xs text-slate-500">{loadError}</p>
        <button
          type="button"
          onClick={loadServices}
          className="mt-4 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700"
        >
          Try again
        </button>
      </section>
    )}

    {/* Service list */}
    {loading ? (
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-[290px] animate-pulse rounded-[24px] border border-white/85 bg-white/60 shadow-sm"
          />
        ))}
      </section>
    ) : !loadError && filteredServices.length === 0 ? (
      <section className="flex min-h-[300px] flex-col items-center justify-center rounded-[26px] border border-white/85 bg-white/55 px-6 py-12 text-center shadow-[0_10px_35px_rgba(35,75,140,0.05)] backdrop-blur-2xl">
        <div className="grid h-16 w-16 place-items-center rounded-2xl border border-blue-100 bg-blue-50/80 text-2xl text-blue-600">
          ✚
        </div>

        <h3 className="mt-5 text-xl font-extrabold tracking-tight text-[#1b3155]">
          {services.length === 0
            ? "No services added yet"
            : "No matching services"}
        </h3>

        <p className="mt-2 max-w-md text-xs leading-6 text-slate-500">
          {services.length === 0
            ? "Add your clinic's first service to make it available for appointment booking."
            : "Try another search term or change the selected filter."}
        </p>

        {services.length === 0 && (
          <button
            type="button"
            onClick={() => {
              setModalService(null);
              setModalOpen(true);
            }}
            className="mt-6 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-3 text-xs font-extrabold text-white shadow-lg shadow-blue-500/20 transition hover:-translate-y-0.5"
          >
            Add your first service
          </button>
        )}
      </section>
    ) : (
      <section className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {filteredServices.map((service) => (
          <ServiceCard
            key={service.id}
            service={service}
            onEdit={(item) => {
              setModalService(item);
              setModalOpen(true);
            }}
            onToggle={toggleService}
            onDelete={deleteService}
            busy={String(busyId) === String(service.id)}
          />
        ))}
      </section>
    )}

    {modalOpen && (
      <ServiceModal
        key={modalService?.id || "new-service"}
        service={modalService}
        onClose={() => {
          if (!saving) {
            setModalOpen(false);
            setModalService(null);
          }
        }}
        onSave={saveService}
        saving={saving}
      />
    )}
  </div>
);

}
