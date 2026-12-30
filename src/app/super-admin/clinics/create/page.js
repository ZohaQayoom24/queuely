"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

const initialForm = {
  clinicName: "",
  doctorName: "",
  phone: "",
  clinicEmail: "",
  address: "",
  ownerName: "",
  ownerEmail: "",
};

const fieldClass =
  "mt-2 w-full rounded-2xl border border-blue-100/80 bg-white/65 px-4 py-3.5 text-sm text-[#172b4d] outline-none backdrop-blur-xl transition-all duration-300 placeholder:text-slate-400 hover:border-blue-200 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-500/10";

const labelClass = "text-sm font-semibold text-[#243b63]";

function FormField({
  label,
  name,
  value,
  onChange,
  placeholder,
  required = false,
  type = "text",
  error,
  maxLength,
}) {
  return (
    <div>
      <label htmlFor={name} className={labelClass}>
        {label}
        {required ? (
          <span className="ml-1 text-red-500">*</span>
        ) : (
          <span className="ml-2 text-[11px] font-normal text-slate-400">
            Optional
          </span>
        )}
      </label>

      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        maxLength={maxLength}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        className={`${fieldClass} ${
          error
            ? "border-red-300 focus:border-red-400 focus:ring-red-500/10"
            : ""
        }`}
      />

      {error && (
        <p
          id={`${name}-error`}
          className="mt-1.5 text-xs font-medium text-red-500"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export default function CreateClinicPage() {
  const router = useRouter();

  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [name]: "",
    }));

    setFeedback(null);
  }

  function validateForm() {
    const nextErrors = {};

    const requiredFields = [
      ["clinicName", "Clinic name"],
      ["doctorName", "Doctor name"],
      ["phone", "Clinic phone"],
      ["ownerName", "Owner name"],
      ["ownerEmail", "Owner email"],
    ];

    for (const [field, label] of requiredFields) {
      const value = form[field].trim();

      if (!value) {
        nextErrors[field] = `${label} is required.`;
      } else if (value.length < 2 && field !== "phone") {
        nextErrors[field] = `${label} must contain at least 2 characters.`;
      }
    }

    if (form.clinicName.trim().length > 150) {
      nextErrors.clinicName = "Clinic name cannot exceed 150 characters.";
    }

    if (form.doctorName.trim().length > 150) {
      nextErrors.doctorName = "Doctor name cannot exceed 150 characters.";
    }

    if (form.phone.trim().length < 7 || form.phone.trim().length > 30) {
      nextErrors.phone = "Phone number must contain 7 to 30 characters.";
    }

    if (form.ownerName.trim().length > 120) {
      nextErrors.ownerName = "Owner name cannot exceed 120 characters.";
    }

    if (form.clinicEmail.trim()) {
      if (
        form.clinicEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.clinicEmail.trim())
      ) {
        nextErrors.clinicEmail = "Please enter a valid clinic email.";
      }
    }

    if (
      form.ownerEmail.trim() &&
      (form.ownerEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.ownerEmail.trim()))
    ) {
      nextErrors.ownerEmail = "Please enter a valid Owner email.";
    }

    if (form.address.trim().length > 255) {
      nextErrors.address = "Address cannot exceed 255 characters.";
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (loading) return;

    setFeedback(null);

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/super-admin/clinics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clinicName: form.clinicName.trim(),
          doctorName: form.doctorName.trim(),
          phone: form.phone.trim(),
          clinicEmail: form.clinicEmail.trim(),
          address: form.address.trim(),
          ownerName: form.ownerName.trim(),
          ownerEmail: form.ownerEmail.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        if (result.errors) {
          const serverErrors = {};

          for (const [field, messages] of Object.entries(result.errors)) {
            if (messages?.length) {
              serverErrors[field] = messages[0];
            }
          }

          setErrors(serverErrors);
        }

        setFeedback({
          type: "error",
          message: result.message || "Unable to create clinic.",
        });

        return;
      }

      setFeedback({
        type: result.invitationSent ? "success" : "warning",
        message: result.message,
      });

      setForm(initialForm);

      window.scrollTo({ top: 0, behavior: "smooth" });

      if (result.invitationSent) {
        setTimeout(() => {
          router.push("/super-admin/clinics");
          router.refresh();
        }, 2200);
      }
    } catch {
      setFeedback({
        type: "error",
        message:
          "Something went wrong. Please check your connection and try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative isolate space-y-8">
      {/* Background Glow */}
      <div className="pointer-events-none absolute -left-20 top-20 -z-10 h-72 w-72 rounded-full bg-blue-300/20 blur-[100px]" />
      <div className="pointer-events-none absolute -right-16 top-[420px] -z-10 h-72 w-72 rounded-full bg-cyan-300/20 blur-[100px]" />

      {/* Page Heading */}
      <section className="flex flex-col justify-between gap-5 animate-[fadeUp_700ms_ease_both] sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            PLATFORM MANAGEMENT
          </span>

          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            Add New Clinic
          </h1>

          <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-500">
            Register a new clinic and invite its Owner to activate their
            account.
          </p>
        </div>

        <Link
          href="/super-admin/clinics"
          className="flex w-fit items-center gap-2.5 rounded-2xl border border-white/80 bg-white/60 px-4 py-3 text-sm font-semibold text-slate-800 shadow-[0_8px_30px_rgba(40,80,150,0.06)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg"
        >
          <span className="flex text-lg text-blue-500">←</span>
         <p className="text-sm font-semibold text-slate-800 ">Back to Clinics</p> 
        </Link>
      </section>

      {/* Feedback */}
      {feedback && (
        <div
          role="alert"
          className={`rounded-2xl border p-4 text-sm font-medium animate-[fadeUp_400ms_ease_both] ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50/80 text-emerald-700"
              : feedback.type === "warning"
                ? "border-amber-200 bg-amber-50/80 text-amber-700"
                : "border-red-200 bg-red-50/80 text-red-600"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_15px_50px_rgba(35,75,140,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl animate-[fadeUp_800ms_ease_both] sm:p-8"
      >
        <div className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent" />

        {/* Clinic Information */}
        <section>
          <div className="mb-6 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/80 text-xl text-blue-600">
              ⌂
            </div>

            <div>
              <h2 className="text-lg font-bold text-[#172b4d]">
                Clinic Information
              </h2>
              <p className="mt-1 text-xs text-slate-400">
               Enter the clinic&apos;s basic registration details.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              label="Clinic Name"
              name="clinicName"
              value={form.clinicName}
              onChange={handleChange}
              placeholder="e.g. City Medical Clinic"
              required
              maxLength={150}
              error={errors.clinicName}
            />

            <FormField
              label="Doctor Name"
              name="doctorName"
              value={form.doctorName}
              onChange={handleChange}
              placeholder="e.g. Dr. Ahmed Khan"
              required
              maxLength={150}
              error={errors.doctorName}
            />

            <FormField
              label="Clinic Phone"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              placeholder="e.g. 03001234567"
              required
              type="tel"
              maxLength={30}
              error={errors.phone}
            />

            <FormField
              label="Clinic Email"
              name="clinicEmail"
              value={form.clinicEmail}
              onChange={handleChange}
              placeholder="clinic@example.com"
              type="email"
              maxLength={254}
              error={errors.clinicEmail}
            />

            <div className="sm:col-span-2">
              <label htmlFor="address" className={labelClass}>
                Clinic Address
                <span className="ml-2 text-[11px] font-normal text-slate-400">
                  Optional
                </span>
              </label>

              <textarea
                id="address"
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="Enter complete clinic address..."
                rows={3}
                maxLength={255}
                aria-invalid={Boolean(errors.address)}
                className={`${fieldClass} resize-y ${
                  errors.address ? "border-red-300 focus:border-red-400" : ""
                }`}
              />

              {errors.address && (
                <p className="mt-1.5 text-xs font-medium text-red-500">
                  {errors.address}
                </p>
              )}
            </div>
          </div>
        </section>

        <div className="my-8 h-px bg-gradient-to-r from-transparent via-blue-200/70 to-transparent" />

        {/* Owner Information */}
        <section>
          <div className="mb-6 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-100 bg-cyan-50/80 text-xl text-cyan-600">
              ◉
            </div>

            <div>
              <h2 className="text-lg font-bold text-[#172b4d]">
                Owner Information
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                The Owner will receive an account activation invitation.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              label="Owner Full Name"
              name="ownerName"
              value={form.ownerName}
              onChange={handleChange}
              placeholder="Enter Owner's full name"
              required
              maxLength={120}
              error={errors.ownerName}
            />

            <FormField
              label="Owner Email"
              name="ownerEmail"
              value={form.ownerEmail}
              onChange={handleChange}
              placeholder="owner@example.com"
              required
              type="email"
              maxLength={254}
              error={errors.ownerEmail}
            />
          </div>
        </section>

        {/* Trial Information */}
        <div className="mt-8 rounded-2xl border border-blue-100/80 bg-blue-50/55 p-4">
          <div className="flex items-start gap-3">
            <span className="text-xl text-blue-500">✦</span>
            <div>
              <p className="text-sm font-bold text-[#23416f]">
                Free Trial Included
              </p>
              <p className="mt-1 text-xs leading-6 text-slate-500">
                A 7-day Free Trial will automatically be assigned to this clinic
                after successful registration.
              </p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-8 flex flex-col-reverse justify-end gap-3 border-t border-blue-100/70 pt-6 sm:flex-row">
          <Link
            href="/super-admin/clinics"
            className="inline-flex items-center justify-center rounded-2xl border border-blue-100 bg-white/70 px-6 py-3.5 transition-all duration-300 hover:bg-white hover:text-slate-800"
          >
            <p className="text-sm font-semibold text-slate-800">Cancel</p>
          </Link>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 px-7 py-3.5 text-sm font-bold text-white shadow-[0_8px_25px_rgba(37,99,235,0.22)] transition-all duration-300 hover:-translate-y-0.5 hover:from-blue-700 hover:to-blue-600 hover:shadow-[0_12px_30px_rgba(37,99,235,0.3)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Creating Clinic...
              </>
            ) : (
              <>
                <span className="text-lg">+</span>
                Create Clinic
              </>
            )}
          </button>
        </div>

        <p className="mt-4 text-right text-[10px] text-slate-400">
          Fields marked with * are required.
        </p>
      </form>

      {/* Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400">
        <span className="font-bold text-blue-500/70">QUEUELY</span>
        <span>SMART CLINIC QUEUE MANAGEMENT</span>
      </footer>

      <style jsx>{`
        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translateY(18px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
