"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const DEFAULT_SETTINGS = {
  platform_name: "Queuely",
  platform_website: "https://queuely.pk",
  support_email: "",
  support_contact: "",
  email_notifications_enabled: true,
  email_verification_required: true,
  max_login_attempts: 5,
  account_lock_duration_hours: 24,
  session_idle_timeout_minutes: 60,
  default_currency: "PKR",
  timezone: "Asia/Karachi",
  date_format: "DD MMM YYYY",
  maintenance_mode: false,
};

function SectionHeading({ icon, title, description }) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/80 text-blue-600">
        <Icon name={icon} />
      </div>

      <div>
        <h2 className="text-base font-bold text-[#142344]">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
    </div>
  );
}

function Icon({ name }) {
  const paths = {
    general: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 1.7-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.1h-2.4v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L8 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H6.7v-2.4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L8 8.6l1.7-1.7.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.1h2.4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.7 1.7-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1V14h-.1a1.7 1.7 0 0 0-1.6 1Z" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    preferences: (
      <>
        <path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3" />
        <path d="M2 14h4m4-6h4m4 8h4" />
      </>
    ),
    maintenance: (
      <>
        <path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 13l-3-3 3.7-3.7Z" />
      </>
    ),
  };

  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}


function SettingsCard({ children, className = "", delay = "0ms" }) {
  return (
    <section
      style={{ animationDelay: delay }}
      className={`animate-[settingsFadeUp_800ms_cubic-bezier(0.22,1,0.36,1)_both] rounded-[26px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.07)] backdrop-blur-2xl transition-all duration-500 hover:border-white hover:shadow-[0_18px_45px_rgba(35,75,140,0.10)] sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}


function Field({ label, name, value, onChange, placeholder, type = "text" }) {
  return (
    <div>
      <label
        htmlFor={name}
        className="mb-2 block text-xs font-semibold text-slate-500"
      >
        {label}
      </label>

      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        maxLength={255}
        className="min-h-12 w-full rounded-xl border border-white/90 bg-white/70 px-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
      />
    </div>
  );
}

function SelectField({ label, name, value, options, onChange }) {
  return (
    <div>
      <label
        htmlFor={name}
        className="mb-2 block text-xs font-semibold text-slate-500"
      >
        {label}
      </label>

      <select
        id={name}
        name={name}
        value={String(value)}
        onChange={(event) => onChange(name, event.target.value)}
        className="min-h-12 w-full rounded-xl border border-white/90 bg-white/70 px-4 text-sm text-slate-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}


function Toggle({ checked, onChange, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-all duration-300 ease-in-out focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60 ${
        checked
          ? "bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.25)]"
          : "bg-slate-300"
      }`}
    >
      <span
        className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-md transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

function SettingRow({
  title,
  description,
  checked,
  onChange,
  disabled = false,
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-slate-200/60 py-5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-[#172b4d]">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="text-xs font-medium text-slate-500">
          {checked ? "Enabled" : "Disabled"}
        </span>

        <Toggle checked={checked} onChange={onChange} disabled={disabled} />
      </div>
    </div>
  );
}

function NumberSetting({
  title,
  description,
  name,
  value,
  onChange,
  min,
  max,
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-slate-200/60 py-5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="text-sm font-semibold text-[#172b4d]">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
      </div>

      <input
        type="number"
        name={name}
        min={min}
        max={max}
        step="1"
        value={value}
        onChange={onChange}
        className="min-h-11 w-full rounded-xl border border-blue-100 bg-white/75 px-4 text-sm text-slate-700 outline-none focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60 sm:w-[220px]"
      />
    </div>
  );
}

export default function SettingsClient() {
  const router = useRouter();

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      try {
        const response = await fetch("/api/super-admin/settings", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load platform settings.",
          );
        }

        if (active) {
          setSettings({
            ...DEFAULT_SETTINGS,
            ...result.settings,
          });
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to load settings.");
          setLoadFailed(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadSettings();

    return () => {
      active = false;
    };
  }, []);

  function updateField(event) {
    const { name, value } = event.target;

    setSettings((current) => ({
      ...current,
      [name]: value,
    }));

    setSuccess("");
    setError("");
  }

  function updateValue(name, value) {
    setSettings((current) => ({
      ...current,
      [name]: value,
    }));

    setSuccess("");
    setError("");
  }

  async function handleSave(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const payload = {
      ...settings,
      max_login_attempts: Number(settings.max_login_attempts),
      account_lock_duration_hours: Number(settings.account_lock_duration_hours),
      session_idle_timeout_minutes: Number(
        settings.session_idle_timeout_minutes,
      ),
    };

    setSaving(true);

    try {
      const response = await fetch("/api/super-admin/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        const details = result.errors
          ? Object.entries(result.errors)
              .map(([field, messages]) => `${field}: ${messages.join(", ")}`)
              .join(" | ")
          : "";

        throw new Error(
          [result.message || "Unable to save settings.", details]
            .filter(Boolean)
            .join(" "),
        );
      }

      setSuccess(result.message || "Settings saved successfully.");

      // Notify Super Admin Shell to refresh platform branding
      window.dispatchEvent(new Event("queuely:platform-settings-updated"));

      router.refresh();
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
          <p className="mt-4 text-sm font-medium text-slate-500">
            Loading platform settings...
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-7 pb-10">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-blue-600">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
            Platform Configuration
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#142344] sm:text-3xl">
            Settings
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Manage your platform configuration and system preferences.
          </p>
        </div>

        <div className="flex w-fit items-center gap-2 rounded-xl border border-blue-100/80 bg-blue-50/70 px-4 py-2.5 text-xs font-semibold text-blue-700">
          <Icon name="shield" />
          Super Admin Access
        </div>
      </div>

      {/* Feedback */}
      {error && (
        <div
          role="alert"
          className="animate-[settingsFadeUp_400ms_ease-out_both] rounded-2xl border border-emerald-200 bg-emerald-50/80 px-5 py-3 text-sm font-medium text-emerald-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-5 py-3 text-sm font-medium text-emerald-700"
        >
          {success}
        </div>
      )}

      {loadFailed && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-5 py-3 text-sm text-amber-800">
          Settings could not be loaded. Saving is disabled until the server
          successfully loads your current values.
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="ml-2 font-bold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* General Settings */}
      <SettingsCard>
        <SectionHeading
          icon="general"
          title="General Settings"
          description="Basic information and identity of your Queuely platform."
        />

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field
            label="Platform Name"
            name="platform_name"
            value={settings.platform_name}
            onChange={updateField}
          />

          <Field
            label="Platform Website"
            name="platform_website"
            value={settings.platform_website}
            onChange={updateField}
          />

          <Field
            label="Support Email"
            name="support_email"
            value={settings.support_email}
            onChange={updateField}
            placeholder="support@example.com"
            type="email"
          />

          <Field
            label="Support Contact"
            name="support_contact"
            value={settings.support_contact}
            onChange={updateField}
            placeholder="Enter support contact"
          />
        </div>
      </SettingsCard>

      {/* Email Settings */}
      <SettingsCard>
        <SectionHeading
          icon="mail"
          title="Email & Notifications"
          description="Configure platform email services and notification preferences."
        />

        <div className="mt-4">
          <SettingRow
            title="Email Notifications"
            description="Enable system-generated email notifications."
            checked={settings.email_notifications_enabled}
            onChange={(value) =>
              updateValue("email_notifications_enabled", value)
            }
          />

          <SettingRow
            title="Email Verification"
            description="Require email verification when an account email is changed."
            checked={settings.email_verification_required}
            onChange={(value) =>
              updateValue("email_verification_required", value)
            }
          />

          <div className="flex flex-col gap-4 border-b border-slate-200/60 py-5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#172b4d]">
                SMTP Configuration
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Email delivery currently uses the server environment
                configuration.
              </p>
            </div>

            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
              Environment Managed
            </span>
          </div>
        </div>
      </SettingsCard>

      {/* Security Settings */}
      <SettingsCard>
        <SectionHeading
          icon="shield"
          title="Security Settings"
          description="Manage authentication and platform security preferences."
        />

        <div className="mt-4">
          <NumberSetting
            title="Maximum Login Attempts"
            description="Allowed failed login attempts before account lockout."
            name="max_login_attempts"
            value={settings.max_login_attempts}
            onChange={updateField}
            min={3}
            max={10}
          />

          <NumberSetting
            title="Account Lock Duration"
            description="Temporary account lock duration in hours."
            name="account_lock_duration_hours"
            value={settings.account_lock_duration_hours}
            onChange={updateField}
            min={1}
            max={168}
          />

          <NumberSetting
            title="Session Idle Timeout"
            description="Inactive session timeout in minutes."
            name="session_idle_timeout_minutes"
            value={settings.session_idle_timeout_minutes}
            onChange={updateField}
            min={5}
            max={480}
          />

          <div className="mt-4 rounded-xl border border-blue-100/70 bg-blue-50/50 px-4 py-3">
            <p className="text-xs leading-5 text-slate-500">
              These values are saved as platform preferences. They will not
              affect active authentication behavior until the security
              integration is implemented and tested.
            </p>
          </div>
        </div>
      </SettingsCard>

      {/* Platform Preferences */}
      <SettingsCard>
        <SectionHeading
          icon="preferences"
          title="Platform Preferences"
          description="Set default regional and formatting preferences."
        />

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Default Currency"
            name="default_currency"
            value={settings.default_currency}
            onChange={updateValue}
            options={[{ value: "PKR", label: "PKR — Pakistani Rupee" }]}
          />

          <SelectField
            label="Timezone"
            name="timezone"
            value={settings.timezone}
            onChange={updateValue}
            options={[
              {
                value: "Asia/Karachi",
                label: "Asia/Karachi (UTC+05:00)",
              },
            ]}
          />

          <SelectField
            label="Date Format"
            name="date_format"
            value={settings.date_format}
            onChange={updateValue}
            options={[{ value: "DD MMM YYYY", label: "DD MMM YYYY" }]}
          />
        </div>
      </SettingsCard>

      {/* Maintenance Mode */}
      <section
        className="relative overflow-hidden rounded-[26px] border border-amber-100/90 bg-linear-to-br from-white/75 via-amber-50/60 to-orange-50/50 p-5 shadow-[0_12px_40px_rgba(140,100,35,0.06)] backdrop-blur-2xl sm:p-6 animate-[settingsFadeUp_800ms_cubic-bezier(0.22,1,0.36,1)_both]"
        style={{ animationDelay: "580ms" }}
      >
        <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-amber-200/20 blur-3xl" />

        <div className="relative">
          <SectionHeading
            icon="maintenance"
            title="Maintenance Mode"
            description="Temporarily restrict platform access during planned maintenance."
          />

          <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-amber-100/80 bg-white/55 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#172b4d]">
                Enable Maintenance Mode
              </h3>

              <p className="mt-1 max-w-xl text-sm leading-6 text-slate-500">
                Save the maintenance preference. Actual platform access
                restrictions will be implemented separately.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
                {settings.maintenance_mode ? "Enabled" : "Currently Off"}
              </span>

              <Toggle
                checked={settings.maintenance_mode}
                onChange={(value) => updateValue("maintenance_mode", value)}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Save Bar */}
      <div className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-2xl border border-white/90 bg-white/85 p-4 shadow-[0_12px_40px_rgba(35,75,140,0.12)] backdrop-blur-2xl sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-slate-500">
          Remember to save your changes before leaving this page.
        </p>

        <button
          type="submit"
          disabled={saving || loadFailed}
          className="group flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-7 py-3 text-sm font-bold text-white shadow-[0_8px_25px_rgba(37,99,235,0.22)] transition-all duration-300 ease-out hover:-translate-y-1 hover:bg-blue-700 hover:shadow-[0_12px_30px_rgba(37,99,235,0.35)] active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none"
        >
          {saving ? "Saving Settings..." : "Save Changes"}
        </button>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400">
        <span className="font-bold text-blue-500/70">QUEUELY</span>
        <span>SMART CLINIC QUEUE MANAGEMENT</span>
      </footer>
    </form>
  );
}
