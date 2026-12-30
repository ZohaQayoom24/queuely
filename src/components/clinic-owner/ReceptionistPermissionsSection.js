"use client";

import { useCallback, useEffect, useState } from "react";

const MODULES = [
  {
    key: "overview",
    title: "Overview",
    description: "Allow access to the Receptionist dashboard overview.",
  },
  {
    key: "appointments",
    title: "Appointments",
    description: "Allow viewing and managing appointments.",
  },
  {
    key: "live_queue",
    title: "Live Queue",
    description: "Allow access to live patient queue operations.",
  },
  {
    key: "services_management",
    title: "Services Management",
    description: "Allow access to clinic services management.",
  },
];

const DEFAULT_PERMISSIONS = {
  overview: false,
  appointments: false,
  live_queue: false,
  services_management: false,
};

async function fetchReceptionistPermissions(signal) {
  const response = await fetch("/api/clinic-owner/receptionist-permissions", {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal,
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Unable to load Receptionist permissions.",
    );
  }

  return {
    receptionist: result.data || null,
    permissions: {
      ...DEFAULT_PERMISSIONS,
      ...(result.data?.permissions || {}),
    },
  };
}

export default function ReceptionistPermissionsSection() {
  const [permissions, setPermissions] = useState(DEFAULT_PERMISSIONS);
  const [receptionist, setReceptionist] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadPermissions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await fetchReceptionistPermissions();
      setReceptionist(data.receptionist);
      setPermissions(data.permissions);
    } catch (err) {
      setError(err.message || "Unable to load permissions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      await Promise.resolve();
      setLoading(true);
      setError("");

      try {
        const data = await fetchReceptionistPermissions(controller.signal);

        if (!controller.signal.aborted) {
          setReceptionist(data.receptionist);
          setPermissions(data.permissions);
        }
      } catch (err) {
        if (err.name !== "AbortError" && !controller.signal.aborted) {
          setError(err.message || "Unable to load permissions.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, []);

  function updatePermission(key, value) {
    setPermissions((current) => ({
      ...current,
      [key]: value,
    }));

    setMessage("");
  }

  async function savePermissions(event) {
    event.preventDefault();

    if (saving || !receptionist) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        "/api/clinic-owner/receptionist-permissions",
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ permissions }),
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to update permissions.");
      }

      setMessage(
        result.message || "Receptionist permissions updated successfully.",
      );

      await loadPermissions();
    } catch (err) {
      setError(err.message || "Unable to update permissions.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-bold text-[#172b4d]">
          Receptionist Permissions
        </h2>

        <p className="mt-1 text-sm leading-6 text-slate-500">
          Choose which dashboard modules your Receptionist can access.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
        >
          {message}
        </div>
      )}

      {loading ? (
        <p className="py-5 text-sm text-slate-500">Loading permissions…</p>
      ) : !receptionist ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-800">
            Receptionist account not found.
          </p>
          <p className="mt-1 text-xs leading-5 text-amber-700">
            Create the shared Receptionist account before configuring its
            permissions.
          </p>
        </div>
      ) : (
        <form onSubmit={savePermissions}>
          <div className="mb-5 rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Shared Receptionist Account
            </p>

            <p className="mt-1 text-sm font-bold text-[#172b4d]">
              {receptionist.name}
            </p>

            <p className="mt-1 text-sm text-slate-500">{receptionist.email}</p>
          </div>

          <div className="divide-y divide-slate-100">
            {MODULES.map((module) => (
              <div
                key={module.key}
                className="flex items-center justify-between gap-4 py-4"
              >
                <div>
                  <p className="text-sm font-semibold text-[#172b4d]">
                    {module.title}
                  </p>

                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    {module.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-label={`${module.title} permission`}
                  aria-checked={permissions[module.key]}
                  onClick={() =>
                    updatePermission(module.key, !permissions[module.key])
                  }
                  className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                    permissions[module.key] ? "bg-blue-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      permissions[module.key] ? "left-6" : "left-1"
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-[#172b4d]">
              Restricted Modules
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600">
                Reports & Analytics — Disabled
              </span>

              <span className="rounded-full bg-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600">
                Clinic Settings — Disabled
              </span>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save Permissions"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
