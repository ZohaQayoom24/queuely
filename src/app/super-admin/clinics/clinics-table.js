"use client";

import { useMemo, useState } from "react";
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

const filters = [
  { label: "All Clinics", value: "all" },
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
  { label: "Trial", value: "trial" },
  { label: "Active Subscription", value: "subscription_active" },
  { label: "Expired", value: "expired" },
  { label: "Cancelled", value: "cancelled" },
  { label: "Suspended", value: "suspended" },
  { label: "No Subscription", value: "none" },
];

export default function ClinicsTable({ clinics }) {
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const filteredClinics = useMemo(() => {
    const query = search.trim().toLowerCase();

    return clinics.filter((clinic) => {
      const matchesSearch = [
        clinic.clinicName,
        clinic.doctorName,
        clinic.phone,
        clinic.email,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      );

      const status = String(clinic.subscriptionStatus || "").toLowerCase();
      const isActive = Number(clinic.isActive) === 1;

      let matchesFilter = true;

      switch (filter) {
        case "active":
          matchesFilter = isActive;
          break;
        case "inactive":
          matchesFilter = !isActive;
          break;
        case "trial":
          matchesFilter = status === "trial";
          break;
        case "subscription_active":
          matchesFilter = status === "active";
          break;
        case "expired":
          matchesFilter = status === "expired";
          break;
        case "cancelled":
          matchesFilter = status === "cancelled";
          break;
        case "suspended":
          matchesFilter = status === "suspended";
          break;
        case "none":
          matchesFilter = !clinic.subscriptionStatus;
          break;
        default:
          matchesFilter = true;
      }

      return matchesSearch && matchesFilter;
    });
  }, [clinics, search, filter]);

  async function handleStatusChange(clinic) {
    const currentlyActive = Number(clinic.isActive) === 1;
    const nextStatus = !currentlyActive;

    const action = nextStatus ? "activate" : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${clinic.clinicName}?`,
    );

    if (!confirmed) return;

    setUpdatingId(clinic.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/super-admin/clinics", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clinicId: clinic.id,
          isActive: nextStatus,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to update clinic status.");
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

  async function handleArchive(clinic) {
    const confirmed = window.confirm(
      `Are you sure you want to archive ${clinic.clinicName}?\n\nThe clinic will disappear from the normal listing. Its data will be preserved, but its users will need to log in again after restoration.`,
    );

    if (!confirmed) return;

    setUpdatingId(clinic.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const response = await fetch(
        `/api/super-admin/clinics/${clinic.id}/archive`,
        {
          method: "POST",
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to archive clinic.");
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

  return (
    <>
      {/* Search and Filters */}
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-slate-400">
            ⌕
          </span>

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search clinic, doctor, phone or email..."
            className="h-12 w-full rounded-2xl border border-blue-100/80 bg-white/65 pl-11 pr-4 text-sm text-[#203657] outline-none transition-all duration-300 placeholder:text-slate-400 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100/60"
          />
        </div>

        <div className="flex w-full items-center gap-2 lg:w-auto">
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="h-12 min-w-0 flex-1 rounded-2xl border border-blue-100/80 bg-white/65 px-4 text-sm font-medium text-[#29466f] outline-none transition-all duration-300 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60 lg:w-[220px] lg:flex-none"
          >
            {filters.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          {(search || filter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
              className="h-12 shrink-0 rounded-2xl border border-blue-100 bg-blue-50/70 px-4 text-xs font-semibold text-blue-600 transition-all duration-300 hover:bg-blue-100"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Feedback Messages */}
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

      {/* Results Count */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs font-medium text-slate-400">
          Showing{" "}
          <span className="font-bold text-[#29466f]">
            {filteredClinics.length}
          </span>{" "}
          of <span className="font-bold text-[#29466f]">{clinics.length}</span>{" "}
          clinics
        </p>
      </div>

      {/* Clinics Table */}
      {filteredClinics.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-blue-50/80">
          <table className="w-full min-w-[1200px] text-left">
            <thead>
              <tr className="border-b border-blue-50/80 bg-blue-50/40 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-4">Clinic</th>
                <th className="px-5 py-4">Contact</th>
                <th className="px-5 py-4">Subscription</th>
                <th className="px-5 py-4">Activation Date</th>
                <th className="px-5 py-4">Account Status</th>
                <th className="px-5 py-4">Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredClinics.map((clinic, index) => {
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
                        {formatDate(clinic.activatedAt)}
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
                          className="min-w-[75px] rounded-xl border border-blue-200/70 bg-white/70 px-3 py-2 text-center text-xs font-semibold !text-blue-600 shadow-[0_4px_15px_rgba(37,99,235,0.08)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50 hover:shadow-[0_8px_24px_rgba(37,99,235,0.18)]"
                        >
                          View
                        </Link>

                        <button
                          type="button"
                          disabled={isUpdating || updatingId !== null}
                          onClick={() => handleStatusChange(clinic)}
                          className={`min-w-[112px] rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50 ${
                            isActive
                              ? "border-rose-200/70 bg-white/70 text-rose-600 shadow-[0_4px_15px_rgba(244,63,94,0.08)] backdrop-blur-xl hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-50 hover:shadow-[0_8px_24px_rgba(244,63,94,0.18)]"
                              : "border-emerald-200/70 bg-white/70 text-emerald-600 shadow-[0_4px_15px_rgba(16,185,129,0.08)] backdrop-blur-xl hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 hover:shadow-[0_8px_24px_rgba(16,185,129,0.18)]"
                          }`}
                        >
                          {isUpdating
                            ? "Updating..."
                            : isActive
                              ? "Deactivate"
                              : "Activate"}
                        </button>

                        <button
                          type="button"
                          disabled={updatingId !== null}
                          onClick={() => handleArchive(clinic)}
                          className="min-w-[85px] rounded-xl border border-amber-200/70 bg-white/70 px-3 py-2 text-xs font-semibold text-amber-700 shadow-[0_4px_15px_rgba(245,158,11,0.08)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-50 hover:shadow-[0_8px_24px_rgba(245,158,11,0.18)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isUpdating ? "Archiving..." : "Archive"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex min-h-55 flex-col items-center justify-center px-4 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] border border-blue-100/80 bg-gradient-to-br from-white to-blue-50/70 text-3xl text-blue-400 shadow-[0_10px_30px_rgba(59,130,246,0.09)]">
            ⌕
          </div>

          <h3 className="text-base font-bold text-[#203657]">
            No matching clinics found
          </h3>

          <p className="mt-2 max-w-[320px] text-sm leading-6 text-slate-400">
            Try another search term or change the selected filter.
          </p>

          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFilter("all");
            }}
            className="mt-4 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2 text-xs font-semibold text-blue-600 transition hover:bg-blue-100"
          >
            Clear Search & Filters
          </button>
        </div>
      )}
    </>
  );
}
