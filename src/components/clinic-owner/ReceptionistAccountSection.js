"use client";

import { useCallback, useEffect, useState } from "react";

async function fetchReceptionistAccount(signal) {
  const response = await fetch("/api/receptionist-shift-code", {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal,
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to load Receptionist account.");
  }

  return {
    account: result.receptionist || null,
    email: result.receptionist?.email || "",
    shiftStatus: result.shiftCode || null,
  };
}

export default function ReceptionistAccountSection() {
  const [account, setAccount] = useState(null);
  const [shiftStatus, setShiftStatus] = useState(null);
  const [email, setEmail] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");


const loadAccount = useCallback(async () => {
  setLoading(true);
  setError("");

  try {
    const data = await fetchReceptionistAccount();
    setAccount(data.account);
    setEmail(data.email);
    setShiftStatus(data.shiftStatus);
  } catch (err) {
    setError(err.message || "Unable to load Receptionist details.");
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
        const data = await fetchReceptionistAccount(controller.signal);

        if (!controller.signal.aborted) {
          setAccount(data.account);
          setEmail(data.email);
          setShiftStatus(data.shiftStatus);
        }
      } catch (err) {
        if (err.name !== "AbortError" && !controller.signal.aborted) {
          setError(err.message || "Unable to load Receptionist details.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, []);

  async function saveEmail(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");
    setMessage("");
    setGeneratedCode("");

    try {
      const response = await fetch("/api/clinic-owner/receptionist-account", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save email.");
      }

      setMessage(result.message);
      await loadAccount();
    } catch (err) {
      setError(err.message || "Unable to save Receptionist email.");
    } finally {
      setSaving(false);
    }
  }

  async function generateCode() {
    if (generating) return;

    setGenerating(true);
    setError("");
    setMessage("");
    setGeneratedCode("");

    try {
      const response = await fetch("/api/receptionist-shift-code", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({}),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to generate shift code.");
      }

      setGeneratedCode(result.code);
      setMessage(result.message || "Shift code generated successfully.");

      await loadAccount();
    } catch (err) {
      setError(err.message || "Unable to generate shift code.");
    } finally {
      setGenerating(false);
    }
  }

  async function deactivateCode() {
    if (deactivating) return;

    const confirmed = window.confirm(
      "Are you sure you want to deactivate the active Receptionist shift code? Existing Receptionist sessions will also be revoked.",
    );

    if (!confirmed) return;

    setDeactivating(true);
    setError("");
    setMessage("");
    setGeneratedCode("");

    try {
      const response = await fetch("/api/receptionist-shift-code", {
        method: "DELETE",
        headers: {
          Accept: "application/json",
        },
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to deactivate shift code.");
      }

      setMessage(result.message);
      await loadAccount();
    } catch (err) {
      setError(err.message || "Unable to deactivate shift code.");
    } finally {
      setDeactivating(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setMessage("Shift code copied.");
    } catch {
      setError("Unable to copy code. Please copy it manually.");
    }
  }

  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-bold text-[#172b4d]">
          Receptionist Account
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Manage your clinic&apos;s shared Receptionist login and shift access code.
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
        <p className="py-5 text-sm text-slate-500">
          Loading Receptionist account…
        </p>
      ) : (
        <>
          <form onSubmit={saveEmail} className="space-y-4">
            <div>
              <label
                htmlFor="receptionist-email"
                className="mb-2 block text-sm font-semibold text-slate-600"
              >
                Receptionist Email Address
              </label>

              <input
                id="receptionist-email"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="reception@example.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-[#172b4d] outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
              />
            </div>

            <button
              type="submit"
              disabled={saving || !email.trim()}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Saving…"
                : account
                  ? "Update Receptionist Email"
                  : "Create Receptionist Account"}
            </button>
          </form>

          <div className="my-6 border-t border-slate-100" />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#172b4d]">
                Shift Code Access
              </h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                The code remains active until you manually deactivate it.
              </p>
            </div>

            {shiftStatus?.isActive ? (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Active
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                No Active Code
              </span>
            )}
          </div>

          {generatedCode && (
            <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4">
              <p className="text-xs font-semibold text-blue-700">
                Newly Generated Shift Code
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-3xl font-bold tracking-[0.25em] text-[#172b4d]">
                  {generatedCode}
                </p>

                <button
                  type="button"
                  onClick={copyCode}
                  className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  Copy Code
                </button>
              </div>

              <p className="mt-3 text-xs leading-5 text-blue-700">
                Save this code securely and share it with your Receptionist. It
                will not be displayed again after leaving this page.
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={generateCode}
              disabled={
                generating ||
                !account ||
                !account.isActive ||
                shiftStatus?.isActive
              }
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating ? "Generating…" : "Generate Shift Code"}
            </button>

            <button
              type="button"
              onClick={deactivateCode}
              disabled={deactivating || !shiftStatus?.isActive}
              className="rounded-xl border border-red-200 bg-white px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deactivating ? "Deactivating…" : "Deactivate Code"}
            </button>
          </div>

          {!account && (
            <p className="mt-4 text-xs leading-5 text-amber-700">
              Create the Receptionist account first. You can generate its shift
              code after the account has been created.
            </p>
          )}
        </>
      )}
    </section>
  );
}
