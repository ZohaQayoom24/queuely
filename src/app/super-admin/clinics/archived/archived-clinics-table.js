"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

function formatDate(value) {
  if (!value) return "Not recorded";

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) return "Not recorded";

  return new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default function ArchivedClinicsTable({ clinics }) {
  const router = useRouter();

  const [updatingId, setUpdatingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleRestore(clinic) {
    const confirmed = window.confirm(
      `Are you sure you want to restore ${clinic.clinicName}?\n\nThe clinic will return to the normal listing. Its previous active or inactive status will remain unchanged.`,
    );

    if (!confirmed) return;

    setUpdatingId(clinic.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const response = await fetch(
        `/api/super-admin/clinics/${clinic.id}/restore`,
        {
          method: "POST",
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to restore clinic.");
      }

      setSuccessMessage(result.message);
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error.message || "Something went wrong. Please try again.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  if (clinics.length === 0) {
    return (
      <div className="flex min-h-60 flex-col items-center justify-center px-4 text-center ">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] border border-blue-100/80 bg-gradient-to-br from-white to-blue-50/70 text-3xl text-black shadow-[0_10px_30px_rgba(59,130,246,0.09)]">
          ◷
        </div>

        <h3 className="text-base font-bold text-[#203657]">
          No archived clinics
        </h3>

        <p className="mt-2 max-w-[320px] text-sm leading-6 text-slate-400">
          Clinics you archive will appear here. You can restore them whenever
          needed.
        </p>
      </div>
    );
  }

  return (
    <>
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-rose-100 bg-rose-50/80 px-4 py-3 text-sm font-medium text-rose-600"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mb-4 rounded-2xl border border-emerald-100 bg-emerald-50/80 px-4 py-3 text-sm font-medium text-emerald-600"
        >
          {successMessage}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-blue-50/80">
        <table className="w-full min-w-[1050px] text-left">
          <thead>
            <tr className="border-b border-blue-50/80 bg-blue-50/40 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-5 py-4">Clinic</th>
              <th className="px-5 py-4">Contact</th>
              <th className="px-5 py-4">Subscription</th>
              <th className="px-5 py-4">Archived Date</th>
              <th className="px-5 py-4">Account Status</th>
              <th className="px-5 py-4">Action</th>
            </tr>
          </thead>

          <tbody>
            {clinics.map((clinic, index) => {
              const isActive = Number(clinic.isActive) === 1;
              const isUpdating = updatingId === clinic.id;

              return (
                <tr
                  key={clinic.id}
                  style={{ animationDelay: `${index * 70}ms` }}
                  className="border-b border-blue-50/60 transition-colors duration-300 hover:bg-white/70 animate-[fadeUp_650ms_ease_both] last:border-b-0"
                >
                  <td className="px-5 py-5">
                    <p className="font-semibold text-[#203657]">
                      {clinic.clinicName}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {clinic.doctorName || "No doctor name"}
                    </p>
                  </td>

                  <td className="px-5 py-5">
                    <p className="text-sm text-slate-600">{clinic.phone}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {clinic.email || "No email"}
                    </p>
                  </td>

                  <td className="px-5 py-5">
                    <p className="text-sm font-semibold capitalize text-[#29466f]">
                      {clinic.subscriptionStatus || "No subscription"}
                    </p>
                    <p className="mt-1 text-xs capitalize text-slate-400">
                      {clinic.billingCycle || "Not assigned"}
                    </p>
                  </td>

                  <td className="px-5 py-5">
                    <p className="text-sm font-medium text-slate-600">
                      {formatDate(clinic.archivedAt)}
                    </p>
                  </td>

                  <td className="px-5 py-5">
                    <span
                      className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${
                        isActive
                          ? "border border-emerald-100 bg-emerald-50/80 text-emerald-600"
                          : "border border-rose-100 bg-rose-50/80 text-rose-600"
                      }`}
                    >
                      {isActive ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td className="px-5 py-5">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/super-admin/clinics/${clinic.id}`}
                        className="min-w-[75px] rounded-xl border border-blue-200/70 bg-white/70 px-3 py-2 text-center text-xs font-semibold !text-blue-600 shadow-[0_4px_15px_rgba(37,99,235,0.08)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50"
                      >
                        View
                      </Link>

                      <button
                        type="button"
                        disabled={updatingId !== null}
                        onClick={() => handleRestore(clinic)}
                        className="min-w-[90px] rounded-xl border border-emerald-200/70 bg-white/70 px-3 py-2 text-xs font-semibold text-emerald-600 shadow-[0_4px_15px_rgba(16,185,129,0.08)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isUpdating ? "Restoring..." : "Restore"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
