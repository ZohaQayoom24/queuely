"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function EditClinicForm({ clinic }) {
  const router = useRouter();

  const [formData, setFormData] = useState({
    clinicName: clinic.clinicName || "",
    doctorName: clinic.doctorName || "",
    phone: clinic.phone || "",
    clinicEmail: clinic.clinicEmail || "",
    address: clinic.address || "",
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(`/api/super-admin/clinics/${clinic.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setError(result.message || "Unable to update clinic details.");
        return;
      }

      setMessage("Clinic details updated successfully.");

      router.refresh();
      router.push(`/super-admin/clinics/${clinic.id}`);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-2xl border border-white/80 bg-white/75 px-4 py-3.5 text-sm text-slate-700 shadow-sm outline-none backdrop-blur-xl transition-all duration-300 placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/70";

  const labelClass = "text-sm font-semibold text-slate-700";

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label htmlFor="clinicName" className={labelClass}>
          Clinic Name
        </label>
        <input
          id="clinicName"
          name="clinicName"
          type="text"
          value={formData.clinicName}
          onChange={handleChange}
          maxLength={150}
          required
          className={inputClass}
          placeholder="Enter clinic name"
        />
      </div>

      <div>
        <label htmlFor="doctorName" className={labelClass}>
          Doctor Name
        </label>
        <input
          id="doctorName"
          name="doctorName"
          type="text"
          value={formData.doctorName}
          onChange={handleChange}
          maxLength={150}
          required
          className={inputClass}
          placeholder="Enter doctor name"
        />
      </div>

      <div>
        <label htmlFor="phone" className={labelClass}>
          Phone Number
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          value={formData.phone}
          onChange={handleChange}
          maxLength={30}
          required
          className={inputClass}
          placeholder="Enter phone number"
        />
      </div>

      <div>
        <label htmlFor="clinicEmail" className={labelClass}>
          Clinic Email
        </label>
        <input
          id="clinicEmail"
          name="clinicEmail"
          type="email"
          value={formData.clinicEmail}
          onChange={handleChange}
          maxLength={254}
          className={inputClass}
          placeholder="Enter clinic email (optional)"
        />
      </div>

      <div>
        <label htmlFor="address" className={labelClass}>
          Clinic Address
        </label>
        <textarea
          id="address"
          name="address"
          value={formData.address}
          onChange={handleChange}
          maxLength={255}
          rows={3}
          className={inputClass}
          placeholder="Enter clinic address (optional)"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-sm font-medium text-rose-600"
        >
          {error}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm font-medium text-emerald-600"
        >
          {message}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200/70 pt-6">
        <button
          type="button"
          onClick={() => router.push(`/super-admin/clinics/${clinic.id}`)}
          disabled={loading}
          className="rounded-2xl border border-white/80 bg-white/70 px-5 py-3 text-sm font-semibold text-slate-600 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={loading}
          className="rounded-2xl border border-blue-500/20 bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(37,99,235,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-[0_10px_25px_rgba(37,99,235,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
