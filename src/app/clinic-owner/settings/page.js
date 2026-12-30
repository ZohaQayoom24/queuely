"use client";

import ReceptionistAccountSection from "@/components/clinic-owner/ReceptionistAccountSection";
import ReceptionistPermissionsSection from "@/components/clinic-owner/ReceptionistPermissionsSection";
import { useCallback, useEffect, useState } from "react";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const DEFAULT_HOURS = DAYS.map((day, index) => ({
  day,
  dayNumber: index + 1,
  enabled: index < 6,
  open: "09:00",
  close: index === 5 ? "14:00" : "17:00",
}));

function Section({ title, description, children }) {
  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-bold text-[#172b4d]">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  min,
  max,
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-600">
        {label}
      </span>
      <input
        type={type}
        value={value}
        min={min}
        max={max}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-[#172b4d] outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
      />
    </label>
  );
}

function Toggle({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-semibold text-[#172b4d]">{label}</p>
        {description ? (
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        ) : null}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          checked ? "bg-blue-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
            checked ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );
}

const initialState = {
  clinic: {
    clinicName: "",
    doctorName: "",
    phone: "",
    email: "",
    address: "",
  },
  queue: {
    avgTime: 10,
    dailyLimit: 50,
    onlineEnabled: true,
    walkinEnabled: true,
    isOpen: true,
    queuePaused: false,
    delayMinutes: 0,
    timezone: "Asia/Karachi",
  },
  branding: true,
  hours: DEFAULT_HOURS,
};

async function fetchSettings() {
  const response = await fetch("/api/clinic-owner/settings", {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  const result = await response.json();

  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.message || "Unable to load clinic settings.");
  }

  return {
    clinic: { ...initialState.clinic, ...result.data.clinic },
    queue: { ...initialState.queue, ...result.data.queue },
    branding: Boolean(result.data.branding),
    hours:
      Array.isArray(result.data.hours) && result.data.hours.length === 7
        ? result.data.hours
        : DEFAULT_HOURS,
  };
}

export default function ClinicSettingsPage() {
  const [settings, setSettings] = useState(initialState);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

const loadSettings = useCallback(async () => {
    try {
      setSettings(await fetchSettings());
    } catch (err) {
      setError(err.message || "Unable to load clinic settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setSettings(await fetchSettings());
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load clinic settings.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  function updateClinic(field, value) {
    setSettings((current) => ({
      ...current,
      clinic: { ...current.clinic, [field]: value },
    }));
  }

  function updateQueue(field, value) {
    setSettings((current) => ({
      ...current,
      queue: { ...current.queue, [field]: value },
    }));
  }

  function updateHour(index, field, value) {
    setSettings((current) => ({
      ...current,
      hours: current.hours.map((day, i) =>
        i === index ? { ...day, [field]: value } : day,
      ),
    }));
  }

  function handleDiscardChanges() {
  setLoading(true);
  setError("");
  setMessage("");
  loadSettings();
}

  async function saveSettings() {
    if (saving) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/clinic-owner/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(settings),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save clinic settings.");
      }

      setMessage(result.message || "Clinic settings saved successfully.");

      await loadSettings();
    } catch (err) {
      setError(err.message || "Unable to save clinic settings.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500 shadow-sm">
        Loading clinic settings…
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-10">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#38bdf8] p-6 text-white shadow-[0_15px_40px_rgba(37,99,235,0.18)] sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />

        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-100">
            Workspace configuration
          </p>

          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
            Clinic Settings
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-50">
            Manage clinic information, operating hours, queue preferences and
            public-page branding.
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      {message ? (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          {message}
        </div>
      ) : null}

      <Section
        title="Clinic Information"
        description="Your clinic's basic contact and identity details."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Clinic Name"
            value={settings.clinic.clinicName}
            onChange={(e) => updateClinic("clinicName", e.target.value)}
            placeholder="Enter clinic name"
          />

          <Field
            label="Doctor Name"
            value={settings.clinic.doctorName}
            onChange={(e) => updateClinic("doctorName", e.target.value)}
            placeholder="Enter doctor name"
          />

          <Field
            label="Phone Number"
            value={settings.clinic.phone}
            onChange={(e) => updateClinic("phone", e.target.value)}
            placeholder="03XX XXXXXXX"
          />

          <Field
            label="Email Address"
            type="email"
            value={settings.clinic.email}
            onChange={(e) => updateClinic("email", e.target.value)}
            placeholder="clinic@example.com"
          />

          <div className="sm:col-span-2">
            <Field
              label="Clinic Address"
              value={settings.clinic.address}
              onChange={(e) => updateClinic("address", e.target.value)}
              placeholder="Enter complete clinic address"
            />
          </div>
        </div>
      </Section>

      <Section
        title="Business Hours"
        description={`Set the days and hours when your clinic operates. Timezone: ${
          settings.queue.timezone || "Asia/Karachi"
        }.`}
      >
        <div className="space-y-3">
          {settings.hours.map((item, index) => (
            <div
              key={item.dayNumber}
              className="grid items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-[1fr_100px_1fr_1fr]"
            >
              <p className="text-sm font-semibold text-[#172b4d]">{item.day}</p>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={item.enabled}
                  onChange={(e) =>
                    updateHour(index, "enabled", e.target.checked)
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Working
              </label>

              <label className="text-xs text-slate-500">
                Opening
                <input
                  type="time"
                  disabled={!item.enabled}
                  value={item.open}
                  onChange={(e) => updateHour(index, "open", e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 disabled:opacity-40"
                />
              </label>

              <label className="text-xs text-slate-500">
                Closing
                <input
                  type="time"
                  disabled={!item.enabled}
                  value={item.close}
                  onChange={(e) => updateHour(index, "close", e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 disabled:opacity-40"
                />
              </label>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Queue Preferences"
        description="Configure token availability and queue behavior."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Average Time Per Patient (minutes)"
            type="number"
            min="1"
            max="240"
            value={String(settings.queue.avgTime)}
            onChange={(e) => updateQueue("avgTime", e.target.value)}
          />

          <Field
            label="Daily Online Token Limit"
            type="number"
            min="1"
            max="10000"
            value={String(settings.queue.dailyLimit)}
            onChange={(e) => updateQueue("dailyLimit", e.target.value)}
          />
        </div>

        <div className="mt-5 divide-y divide-slate-100">
          <Toggle
            label="Online Tokens"
            description="Allow patients to book tokens online."
            checked={settings.queue.onlineEnabled}
            onChange={(v) => updateQueue("onlineEnabled", v)}
          />

          <Toggle
            label="Walk-in Tokens"
            description="Allow reception to issue walk-in tokens."
            checked={settings.queue.walkinEnabled}
            onChange={(v) => updateQueue("walkinEnabled", v)}
          />

          <Toggle
            label="Clinic Open"
            description="Control whether the clinic is currently accepting tokens."
            checked={settings.queue.isOpen}
            onChange={(v) => updateQueue("isOpen", v)}
          />

          <Toggle
            label="Pause Queue"
            description="Temporarily stop queue operations."
            checked={settings.queue.queuePaused}
            onChange={(v) => updateQueue("queuePaused", v)}
          />
        </div>

        <div className="mt-5 max-w-sm">
          <Field
            label="Additional Delay (minutes)"
            type="number"
            min="0"
            max="1440"
            value={String(settings.queue.delayMinutes)}
            onChange={(e) => updateQueue("delayMinutes", e.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Clinic Branding"
        description="Control Queuely branding on the public-facing clinic page."
      >
        <Toggle
          label="Show Queuely Branding"
          description="When enabled, patients can see Queuely branding on your public clinic page. Internal dashboard branding remains unchanged."
          checked={settings.branding}
          onChange={(value) =>
            setSettings((current) => ({
              ...current,
              branding: value,
            }))
          }
        />
      </Section>

      {/* Receptionist Management */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ReceptionistAccountSection />
        <ReceptionistPermissionsSection />
      </div>

      {/* Settings Actions */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={handleDiscardChanges}
          disabled={saving}
          className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
        >
          Discard Changes
        </button>

        <button
          type="button"
          onClick={saveSettings}
          disabled={saving}
          className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>
    </div>
  );
}
