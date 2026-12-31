"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import PublicClinicHeader from "./PublicClinicHeader";
import {
  Card,
  CardContent,
} from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  Award,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  HeartPulse,
  ShieldCheck,
  Stethoscope,
  Mail,
MapPin,
Phone,
} from "lucide-react";

function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function BookingModal({ clinic, onClose, onOpenTracking }) {
  const [form, setForm] = useState({
    patientName: "",
    patientPhone: "",
    patientEmail: "",
    serviceId: "",
    consultationDate: getLocalDate(),
    consultationTime: "",
  });

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [trackingCopyStatus, setTrackingCopyStatus] = useState("idle");

  const services = clinic.services || [];

  function updateField(event) {
    setForm((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setResult(null);

    try {
      const response = await fetch(
        `/api/public/clinics/${encodeURIComponent(clinic.slug)}/appointments`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...form,
            serviceId: Number(form.serviceId),
            patientEmail: form.patientEmail || "",
            idempotencyKey: crypto.randomUUID(),
          }),
        },
      );

      const data = await response.json();


if (!response.ok || !data.success) {
  if (data.code === "TIME_CONFLICT") {
    setResult({
      success: false,
      message: data.message,
      suggestedTime: data.suggestedTime || null,
    });
    return;
  }

  throw new Error(data.message || "Unable to book your appointment.");
}


      setResult({
        success: true,
        message: "Your appointment has been successfully booked.",
        appointment: data.appointment,
        emailSent: data.emailSent,
      });
    } catch (error) {
      setResult({
        success: false,
        message: error.message || "Something went wrong.",
      });
    } finally {
      setLoading(false);
    }
  }

    async function handleCopyTrackingCode() {
    const code = result?.appointment?.publicTokenId;

    if (!code) return;

    try {
      await navigator.clipboard.writeText(code);

      setTrackingCopyStatus("copied");

      window.setTimeout(() => {
        setTrackingCopyStatus("idle");
      }, 2000);
    } catch {
      setTrackingCopyStatus("failed");
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200/90 bg-slate-50/80 px-4 py-3.5 text-sm text-slate-800 outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-blue-200 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-white/10 dark:bg-slate-800/80 dark:text-white dark:placeholder:text-slate-400 dark:focus:bg-slate-800";

  const labelClass =
    "mb-2 block text-[13px] font-semibold tracking-wide text-slate-700 dark:text-slate-300";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/65 p-3 backdrop-blur-xl sm:p-5"
      onClick={onClose}
    >
      <div
        className="relative my-auto w-full max-w-[540px] animate-[modalEnter_0.4s_ease-out] overflow-hidden rounded-[30px] border border-white/70 bg-white/85 shadow-[0_30px_100px_rgba(15,23,42,0.30)] backdrop-blur-2xl dark:border-white/15 dark:bg-[#101a30]/90 dark:shadow-[0_30px_100px_rgba(0,0,0,0.55)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full bg-blue-400/25 blur-[80px]" />
        <div className="pointer-events-none absolute -bottom-28 -left-24 h-64 w-64 rounded-full bg-cyan-400/20 blur-[80px]" />

        {/* Header */}
        <div className="relative border-b border-slate-200/70 px-6 pb-6 pt-7 dark:border-white/10 sm:px-8 sm:pt-8">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/40 bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-500/25">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-7 w-7"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="5" width="18" height="16" rx="3" />
                  <path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h6" />
                </svg>
              </div>

              <div>
                <span className="text-[10px] font-bold tracking-[0.2em] text-blue-600 dark:text-cyan-300">
                  ONLINE APPOINTMENT
                </span>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Book Your Visit
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                  Schedule your consultation with us.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close booking form"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white/70 text-xl text-slate-500 backdrop-blur-md transition hover:rotate-90 hover:border-red-200 hover:bg-red-50 hover:text-red-500 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-red-500/10"
            >
              ×
            </button>
          </div>
        </div>

        {/* Form / Success */}
        <div className="relative px-6 py-6 sm:px-8 sm:py-7">
          {result?.success ? (
            <div className="relative isolate overflow-hidden rounded-[28px] border border-blue-200/60 bg-white/55 p-5 shadow-[0_20px_60px_rgba(37,99,235,0.10)] backdrop-blur-2xl dark:border-white/15 dark:bg-white/[0.05] sm:p-7">
              <div className="pointer-events-none absolute -right-20 -top-20 -z-10 h-52 w-52 rounded-full bg-blue-400/25 blur-[70px]" />
              <div className="pointer-events-none absolute -bottom-20 -left-16 -z-10 h-52 w-52 rounded-full bg-cyan-400/20 blur-[70px]" />

              {/* Success icon */}
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[26px] border border-emerald-300/40 bg-emerald-400/10 shadow-[0_0_35px_rgba(16,185,129,0.12)] backdrop-blur-xl">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-10 w-10 text-emerald-500"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m5 12 4 4L19 6" />
                </svg>
              </div>

              <div className="mt-5 text-center">
                <span className="inline-flex rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-1.5 text-[10px] font-bold tracking-[0.18em] text-emerald-600 dark:text-emerald-400">
                  BOOKING REQUEST RECEIVED
                </span>

                <h3 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Your Booking Is Reserved!
                </h3>

                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-300">
                  {result.message}
                </p>
              </div>


{result?.suggestedTime && (
  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/20 dark:bg-amber-500/10">
    <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
      Suggested available time: {result.suggestedTime}
    </p>

    <button
      type="button"
      onClick={() => {
        setForm((previous) => ({
          ...previous,
          consultationTime: result.suggestedTime,
        }));
        setResult(null);
      }}
      className="mt-3 w-full rounded-lg bg-blue-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-700"
    >
      Use Suggested Time
    </button>
  </div>
)}


              {/* Appointment details */}
              {result.appointment && (
                <div className="mt-7 overflow-hidden rounded-2xl border border-blue-200/60 bg-blue-50/45 backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04]">
                  <div className="border-b border-blue-200/50 bg-gradient-to-r from-blue-600/10 to-cyan-500/10 px-5 py-5 text-center dark:border-white/10">
                    <p className="text-[10px] font-bold tracking-[0.2em] text-blue-600 dark:text-cyan-300">
                      YOUR TOKEN NUMBER
                    </p>

                    <p className="mt-2 text-5xl font-black tracking-tight text-blue-700 dark:text-white">
                      #{result.appointment.tokenNumber}
                    </p>

                    <span className="mt-3 inline-flex rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[10px] font-bold tracking-wider text-amber-700 dark:text-amber-300">
                      AWAITING RECEPTION VERIFICATION
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-5 p-5">
                    {[
                      ["Patient", result.appointment.patientName],
                      ["Clinic", result.appointment.clinicName],
                      ["Service", result.appointment.serviceName],
                      ["Date", result.appointment.consultationDate],
                      ["Time", result.appointment.consultationTime],
                      [
                        "Consultation Fee",
                        result.appointment.consultationFee != null
                          ? `PKR ${result.appointment.consultationFee}`
                          : "Not available",
                      ],
                    ].map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          {label}
                        </p>
                        <p className="mt-1 break-words text-sm font-bold text-slate-800 dark:text-slate-100">
                          {value ?? "Not available"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.appointment?.publicTokenId && (
                <div className="mt-5 rounded-2xl border border-blue-200/60 bg-blue-50/60 p-4 dark:border-blue-300/15 dark:bg-blue-500/[0.07]">
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-cyan-300">
                    Your Private Tracking Code
                  </p>
                  <p className="mt-2 break-all rounded-lg bg-white/80 p-3 font-mono text-xs leading-6 text-slate-700 dark:bg-slate-950/40 dark:text-slate-200">
                    {result.appointment.publicTokenId}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Save this code. You will need it to securely check your token status. Do not share it publicly.
                  </p>
                  <button
  type="button"
  onClick={handleCopyTrackingCode}
  className={`mt-3 w-full rounded-xl border px-4 py-3 text-xs font-bold transition ${
    trackingCopyStatus === "copied"
      ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
      : trackingCopyStatus === "failed"
        ? "border-red-300 bg-red-50 text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-300"
        : "border-blue-200 bg-white text-blue-700 hover:bg-blue-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-cyan-200 dark:hover:bg-white/10"
  }`}
>
  {trackingCopyStatus === "copied"
    ? "✓ Copied!"
    : trackingCopyStatus === "failed"
      ? "Copy Failed — Try Again"
      : "Copy Tracking Code"}
</button>

                </div>
              )}

              {/* Reception instructions */}
              <div className="mt-5 rounded-2xl border border-cyan-200/50 bg-cyan-50/45 p-4 backdrop-blur-xl dark:border-cyan-300/10 dark:bg-cyan-400/[0.05]">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-slate-700 dark:bg-cyan-400/10 dark:text-cyan-300">
                    ℹ
                  </span>
                  <p className="text-sm font-bold text-blue-900 dark:text-cyan-200">
                    Important Instructions
                  </p>
                </div>

                <ul className="mt-3 space-y-2.5 pl-5 text-xs leading-6 text-slate-400 dark:text-slate-300 text-3xl">
                  <li>
                    Your appointment booking is confirmed.
                  </li>
                  <li>
                    Please arrive at the clinic reception at least{" "}
                    <strong>5 minutes before</strong> your scheduled appointment.
                  </li>
                  <li>
                    Complete your payment at the reception to verify and
                    activate your token.
                  </li>
                  <li>
                    Your token will join the live clinic queue after reception
                    verification.
                  </li>
                </ul>
              </div>

              {/* Email status */}
              {form.patientEmail && typeof result.emailSent === "boolean" && (
                <p className="mt-4 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {result.emailSent
                    ? "✉ Appointment details have been sent to your email."
                    : "Your appointment is booked. Email delivery could not be completed."}
                </p>
              )}

              <button
                type="button"
                onClick={onClose}
                className="mt-6 w-full rounded-xl border border-blue-400/20 bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-4 text-sm font-bold text-white shadow-[0_10px_30px_rgba(37,99,235,0.25)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_35px_rgba(37,99,235,0.35)]"
              >
                Done
                <span className="ml-2">→</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className={labelClass}>Patient Name</label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  name="patientName"
                  value={form.patientName}
                  onChange={updateField}
                  placeholder="Enter your full name"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Phone Number</label>
                <input
                  required
                  name="patientPhone"
                  minLength={7}
                  maxLength={30}
                  value={form.patientPhone}
                  onChange={updateField}
                  placeholder="Enter your phone number"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>
                  Email Address{" "}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="email"
                  name="patientEmail"
                  maxLength={254}
                  value={form.patientEmail}
                  onChange={updateField}
                  placeholder="Enter your email address"
                  className={inputClass}
                />
                <p className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-blue-600 dark:text-cyan-300">
                  <span>✉</span>
                  <span>
                    Provide your email to receive your appointment details
                    and reception instructions.
                  </span>
                </p>
              </div>

              <div>
                <label className={labelClass}>Select Service</label>
                <select
                  required
                  name="serviceId"
                  value={form.serviceId}
                  onChange={updateField}
                  className={inputClass}
                >
                  <option value="">Choose a service</option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Preferred Date</label>
                  <input
                    required
                    type="date"
                    name="consultationDate"
                    min={getLocalDate()}
                    value={form.consultationDate}
                    onChange={updateField}
                    className={`${inputClass} min-w-0 px-2.5 sm:px-4`}
                  />
                </div>

                <div>
                  <label className={labelClass}>Preferred Time</label>
                  <input
                    required
                    type="time"
                    name="consultationTime"
                    value={form.consultationTime}
                    onChange={updateField}
                    className={`${inputClass} min-w-0 px-2.5 sm:px-4`}
                  />
                </div>
              </div>

              {result && !result.success && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-300"
                >
                  {result.message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || services.length === 0}
                className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-blue-600 to-cyan-500 px-5 py-4 text-sm font-bold text-white shadow-[0_10px_25px_rgba(37,99,235,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(37,99,235,0.35)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Booking Your Appointment...
                  </>
                ) : (
                  <>
                    Confirm Appointment
                    <span className="transition-transform duration-200 group-hover:translate-x-1">
                      →
                    </span>
                  </>
                )}
              </button>

              {services.length === 0 && (
                <p className="text-center text-xs text-amber-600">
                  No services are currently available for booking.
                </p>
              )}

              <p className="text-center text-[11px] leading-5 text-slate-400 dark:text-slate-500">
                Arrive 5 minutes before your appointment and complete payment
                at reception to activate your token in the live queue.
              </p>
            </form>
          )}
        </div>
      </div>

      <style jsx>{`
        @keyframes modalEnter {
          from {
            opacity: 0;
            transform: translateY(18px) scale(0.97);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
    </div>
  );
}


function TrackingModal({ clinic, onClose, initialCode = "" }) {
  const [trackingCode, setTrackingCode] = useState(initialCode);
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);

  const eventSourceRef = useRef(null);

  function closeStream() {
    eventSourceRef.current?.close();
    eventSourceRef.current = null;
    setLive(false);
  }

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  async function handleTrack(event) {
    event.preventDefault();

    if (Date.now() < cooldownUntil) {
      setError("Too many requests. Please wait before trying again.");
      return;
    }

    setError("");
    setTracking(null);
    closeStream();

    const normalizedCode = trackingCode.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(normalizedCode)) {
      setError("Enter the 64-character tracking code provided with your booking.");
      return;
    }

    setLoading(true);

    try {
      const query = new URLSearchParams({
        clinic: clinic.slug,
        code: normalizedCode,
      });

      const response = await fetch(
        `/api/public/track?${query.toString()}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok || !result.success || !result.tracking) {
        throw new Error(result.message || "Unable to find your token.");
      }

      setTracking(result.tracking);

      const stream = new EventSource(
        `/api/public/track/stream?${query.toString()}`,
      );

      eventSourceRef.current = stream;

      stream.addEventListener("open", () => setLive(true));

      stream.addEventListener("tracking", (message) => {
        try {
          const data = JSON.parse(message.data);
          setTracking(data);
        } catch {
          // Ignore malformed stream messages.
        }
      });

      stream.addEventListener("tracking-error", () => {
        closeStream();
      });

      stream.onerror = () => {
        closeStream();
        setCooldownUntil(Date.now() + 10000);
        setLive(false);
        setError("Tracking connection interrupted. Please wait before retrying.");
      };
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const patient = tracking?.patientToken;
  const current = tracking?.currentToken;

  function formatPreferredTime(value) {
  if (!value) return "Not available";

  const [hours, minutes] = String(value).slice(0, 5).split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const formattedHour = hours % 12 || 12;

  return `${formattedHour}:${String(minutes).padStart(2, "0")} ${period}`;
}

 const statusLabels = {
  pending_confirmation: "Appointment reserved — awaiting arrival",
  waiting: "Checked in — waiting in queue",
  called: "Your token has been called",
  in_service: "Consultation in progress",
  completed: "Consultation completed",
  skipped: "Token skipped",
  no_show: "Marked as no-show",
  cancelled: "Token cancelled",
};

  const inputClass =
    "w-full rounded-xl border border-slate-200/90 bg-slate-50/80 px-4 py-3.5 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-white/10 dark:bg-slate-800/80 dark:text-white dark:focus:bg-slate-800";

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/65 p-3 backdrop-blur-xl sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tracking-title"
        className="relative my-auto w-full max-w-[600px] animate-[modalEnter_0.4s_ease-out] overflow-hidden rounded-[30px] border border-white/70 bg-white/90 shadow-[0_30px_100px_rgba(15,23,42,0.30)] backdrop-blur-2xl dark:border-white/15 dark:bg-[#101a30]/95 dark:shadow-[0_30px_100px_rgba(0,0,0,0.55)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full bg-blue-400/25 blur-[80px]" />
        <div className="pointer-events-none absolute -bottom-28 -left-24 h-64 w-64 rounded-full bg-cyan-400/20 blur-[80px]" />

        {/* Modal Header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-slate-200/70 px-6 pb-6 pt-7 dark:border-white/10 sm:px-8">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-2xl font-black text-white shadow-lg shadow-blue-500/25">
              Q
            </div>

            <div>
              <span className="text-[10px] font-bold tracking-[0.2em] text-blue-600 dark:text-cyan-300">
                LIVE QUEUE TRACKING
              </span>
              <h2
                id="tracking-title"
                className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl"
              >
                Track Your Token
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Stay updated with your clinic queue.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tracking"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white/70 text-xl text-slate-500 transition hover:rotate-90 hover:border-red-200 hover:bg-red-50 hover:text-red-500 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300"
          >
            ×
          </button>
        </div>

        <div className="relative max-h-[75vh] overflow-y-auto px-6 py-6 sm:px-8 sm:py-7">

          {/* Tracking Form */}
          {!tracking && (
            <form onSubmit={handleTrack} className="space-y-5">
              <div className="rounded-2xl border border-blue-200/60 bg-blue-50/50 p-4 dark:border-blue-400/15 dark:bg-blue-500/[0.07]">
                <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Enter the private tracking code shown on your appointment receipt.
                  It securely identifies your token without asking for personal details.
                </p>
              </div>

              <div>
                <label className="mb-2 block text-[13px] font-semibold text-slate-700 dark:text-slate-300">
                  Private Tracking Code
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={64}
                  minLength={64}
                  required
                  value={trackingCode}
                  onChange={(event) =>
                    setTrackingCode(event.target.value.replace(/[^a-fA-F0-9]/g, "").slice(0, 64))
                  }
                  placeholder="Paste your 64-character tracking code"
                  className={`${inputClass} font-mono tracking-wide`}
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-300"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-blue-600 to-cyan-500 px-5 py-4 text-sm font-bold text-white shadow-[0_10px_25px_rgba(37,99,235,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(37,99,235,0.35)] disabled:cursor-wait disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Checking Your Token...
                  </>
                ) : (
                  <>
                    Track My Token
                    <span className="transition-transform group-hover:translate-x-1">
                      →
                    </span>
                  </>
                )}
              </button>

              <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
                Your details are verified securely.
              </p>
            </form>
          )}

          {/* Tracking Result */}
          {tracking && patient && (
            <div className="space-y-5">
              <div className="relative overflow-hidden rounded-[24px] border border-blue-200/60 bg-gradient-to-br from-blue-50 to-cyan-50 p-6 text-center dark:border-white/10 dark:from-blue-500/15 dark:to-cyan-500/[0.06]">
                <span className="text-[10px] font-bold tracking-[0.2em] text-blue-600 dark:text-cyan-300">
                  YOUR TOKEN NUMBER
                </span>

                <h3 className="mt-2 text-5xl font-black tracking-tight text-blue-700 dark:text-white">
                  #{patient.tokenNumber}
                </h3>

                <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-blue-200">
                  {statusLabels[patient.status] || patient.status}
                </p>

                <div className="mt-4 flex justify-center">
                  <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-bold tracking-wider ${
                    live
                      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-600 dark:text-emerald-300"
                      : "border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-300"
                  }`}>
                    <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-emerald-500" : "bg-amber-500"}`} />
                    {live ? "LIVE UPDATES" : "CONNECTING"}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
  <div className="rounded-2xl border border-slate-200/80 bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.05]">
    <p className="text-xs text-slate-500 dark:text-slate-400">
      Preferred Date
    </p>
    <strong className="mt-2 block text-sm font-bold text-slate-900 dark:text-white">
      {patient.consultationDate || "Not available"}
    </strong>
  </div>

  <div className="rounded-2xl border border-slate-200/80 bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.05]">
    <p className="text-xs text-slate-500 dark:text-slate-400">
      Preferred Appointment
    </p>
    <strong className="mt-2 block text-sm font-bold text-slate-900 dark:text-white">
      {formatPreferredTime(patient.consultationTime)}
    </strong>
  </div>
</div>

  <div className="grid grid-cols-2 gap-3">
  <div className="rounded-2xl border border-slate-200/80 bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.05]">
    <p className="text-xs text-slate-500 dark:text-slate-400">
      Patients Ahead
    </p>

    <strong className="mt-2 block text-3xl font-extrabold text-slate-900 dark:text-white">
      {["waiting", "pending_confirmation"].includes(patient.status)
        ? patient.patientsAhead ?? 0
        : "—"}
    </strong>
  </div>

  <div className="rounded-2xl border border-slate-200/80 bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.05]">
    <p className="text-xs text-slate-500 dark:text-slate-400">
      Estimated Wait
    </p>

    <strong className="mt-2 block text-3xl font-extrabold text-slate-900 dark:text-white">
      {["waiting", "pending_confirmation"].includes(patient.status)
        ? `${patient.estimatedWaitMinutes ?? 0} min`
        : patient.status === "completed"
          ? "Done"
          : "—"}
    </strong>
  </div>
</div>

<div className="rounded-2xl border border-slate-200/80 bg-white/50 p-5 dark:border-white/10 dark:bg-white/[0.04]">
  <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">
    Current Queue
  </h3>

  <div className="flex items-center justify-between gap-3 rounded-xl bg-blue-50/80 p-4 dark:bg-blue-500/10">
    <div>
      <p className="text-[10px] font-bold tracking-wider text-blue-600 dark:text-cyan-300">
        NOW SERVING
      </p>

      <strong className="mt-1 block text-2xl text-slate-900 dark:text-white">
        {current?.tokenNumber != null
          ? `#${current.tokenNumber}`
          : "No active token"}
      </strong>
    </div>

    <span className="text-xs text-slate-500 dark:text-slate-400">
      {current
        ? current.status === "in_service"
          ? "In consultation"
          : "Token called"
        : "Waiting for next token"}
    </span>
  </div>


                <div className="mt-5 grid grid-cols-2 gap-4">
                  <div>
                    <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      Past Tokens
                    </p>
                    {tracking.pastTokens?.length ? (
                      tracking.pastTokens.map((item) => (
                        <div key={item.tokenNumber} className="mb-2 flex justify-between rounded-lg bg-slate-100 px-3 py-2 text-xs dark:bg-white/[0.06]">
                          <strong>#{item.tokenNumber}</strong>
                          <span className="text-slate-500">Completed</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400">No completed tokens.</p>
                    )}
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      Upcoming
                    </p>
                 
{tracking.upcomingTokens?.length ? (
  tracking.upcomingTokens.map((item) => (
    <div
      key={item.tokenNumber}
      className="mb-2 flex justify-between rounded-lg bg-slate-100 px-3 py-2 text-xs dark:bg-white/[0.06]"
    >
      <strong>#{item.tokenNumber}</strong>
      <span className="text-slate-500">
        {item.status === "pending_confirmation"
          ? "Reserved"
          : "Waiting"}
      </span>
    </div>
  ))
) : (
  <p className="text-xs text-slate-400">
    No upcoming tokens.
  </p>
)}
                  </div>
                </div>
              </div>

             {patient.status === "pending_confirmation" && (
  <p className="rounded-xl border border-amber-300/40 bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
    Your appointment is reserved in the clinic schedule. You are not
    checked in yet, so you are not counted among physically waiting
    patients. Please visit reception for arrival verification and
    consultation-fee collection.
  </p>
)}
            

              {patient.status === "no_show" && (
                <p className="rounded-xl border border-amber-300/40 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  Reception has marked this token as no-show. Please contact the clinic for assistance.
                </p>
              )}

              {tracking.queue?.isPaused && (
                <p className="rounded-xl border border-amber-300/40 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  The clinic queue is temporarily paused. Your estimated wait may change.
                </p>
              )}

              {!tracking.queue?.isOpen && (
                <p className="rounded-xl border border-amber-300/40 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  The clinic is currently closed.
                </p>
              )}

              <div className="flex flex-wrap justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
  <span>
    Average consultation: {tracking.queue?.averageTime ?? "—"} min
  </span>

  <span>
    {tracking.queue?.waitingCount ?? 0} physically waiting
  </span>

  <span>
    {tracking.queue?.reservedCount ?? 0} reserved
  </span>
</div>

              <button
                type="button"
                onClick={() => {
                  closeStream();
                  setTracking(null);
                  setTrackingCode("");
                  setError("");
                  setCooldownUntil(0);
                }}
                className="w-full rounded-xl border border-blue-200 bg-blue-50/70 px-5 py-3.5 text-sm font-bold text-blue-700 transition hover:bg-blue-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-cyan-200 dark:hover:bg-white/10"
              >
                Track Another Token
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}




export default function PublicClinicPage({ clinic }) {
  const [bookingOpen, setBookingOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [trackingInitialCode, setTrackingInitialCode] = useState("");
  const [activeAction, setActiveAction] = useState("walk");

  const services = clinic.services || [];
  const queue = clinic.queue || {};
  const hours = clinic.hours || [];

  useEffect(() => {
    const sections = document.querySelectorAll("[data-character-action]");

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveAction(entry.target.getAttribute("data-character-action"));
          }
        });
      },
      {
        threshold: 0.35,
        rootMargin: "-10% 0px -25% 0px",
      },
    );

    sections.forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, []);

  return (
    <main className="min-h-screen overflow-x-clip bg-[#f7faff] text-slate-800 dark:bg-[#080D1B] dark:text-slate-100">
      {/* Navigation */}
      <PublicClinicHeader
        clinic={clinic}
        onBookClick={() => setBookingOpen(true)}
      />

   
      

   
{/* HERO SECTION */}
<section
  id="home"
  className="relative isolate min-h-[720px] overflow-hidden bg-[#edf5ff] dark:bg-[#080f20]"
>
  {/* Heartbeat background */}
  <video
    autoPlay
    muted
    loop
    playsInline
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover opacity-25 dark:opacity-20"
  >
    <source
      src="/videos/medical-heartbeat-bg.mp4"
      type="video/mp4"
    />
  </video>

  {/* Background overlay */}
  <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-[#f4f8ff]/95 via-[#edf5ff]/80 to-[#e8f7ff]/70 dark:from-[#080f20]/95 dark:via-[#0b1730]/85 dark:to-[#081b32]/80" />

  {/* Ambient lighting */}
  <div className="pointer-events-none absolute -left-40 top-10 -z-10 h-[420px] w-[420px] rounded-full bg-blue-400/20 blur-[120px] dark:bg-blue-600/15" />
  <div className="pointer-events-none absolute -right-40 bottom-0 -z-10 h-[450px] w-[450px] rounded-full bg-cyan-400/20 blur-[120px] dark:bg-cyan-500/10" />

  <div className="mx-auto grid min-h-[720px] max-w-7xl grid-cols-1 items-center gap-8 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:gap-10 lg:px-8">

    {/* LEFT — CLINIC INTRODUCTION */}
    <div className="relative z-10 flex flex-col justify-center">
      <span className="inline-flex w-fit items-center gap-2 rounded-full border border-blue-200/70 bg-white/50 px-4 py-2 text-xs font-bold tracking-wider text-blue-700 shadow-sm backdrop-blur-xl dark:border-cyan-300/20 dark:bg-white/[0.06] dark:text-cyan-300">
        <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-500 shadow-[0_0_12px_#06b6d4]" />
        YOUR HEALTH, OUR PRIORITY
      </span>

      <h1 className="mt-7 max-w-xl text-4xl font-extrabold leading-[1.12] tracking-tight text-[#102344] dark:text-white sm:text-5xl lg:text-[60px]">
        Better Care.
        <span className="mt-2 block bg-gradient-to-r from-blue-600 via-cyan-500 to-blue-400 bg-clip-text text-transparent dark:from-[#9EC0EF] dark:via-cyan-300 dark:to-blue-400">
          Healthier Lives.
        </span>
      </h1>

      <p className="mt-6 max-w-xl text-base leading-8 text-slate-600 dark:text-slate-300 sm:text-lg">
        Welcome to {clinic.name}. Get access to professional
        healthcare and enjoy a smoother, smarter appointment
        experience.
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={!queue.onlineEnabled}
          onClick={() => setBookingOpen(true)}
          className="h-12 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 px-7 text-sm font-bold text-white shadow-[0_8px_25px_rgba(37,99,235,0.25)] transition-all duration-300 hover:-translate-y-1 hover:from-blue-700 hover:to-cyan-600 disabled:opacity-50"
        >
          Book Your Appointment
          <span className="ml-2">→</span>
        </Button>

       <Button
  type="button"
  variant="outline"
  onClick={() => setTrackingOpen(true)}
  className="h-12 rounded-2xl border-blue-200 bg-white/50 px-7 text-sm font-bold text-blue-700 backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:bg-white/80 dark:border-white/15 dark:bg-white/[0.06] dark:text-cyan-200 dark:hover:bg-white/10"
>
  Track Your Token
</Button>
      </div>

      {/* CLINIC STATS */}
      <div className="mt-11 grid max-w-xl grid-cols-3 gap-4 border-t border-blue-200/70 pt-7 dark:border-white/10">
        <div>
          <p className="text-2xl font-extrabold text-[#142b50] dark:text-white sm:text-3xl">
            {services.length}+
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400 sm:text-sm">
            Medical Services
          </p>
        </div>

        <div>
          <p className="text-2xl font-extrabold text-[#142b50] dark:text-white sm:text-3xl">
            {queue.averageTime || 10} min
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400 sm:text-sm">
            Average Consultation
          </p>
        </div>

        <div>
          <p
            className={`text-2xl font-extrabold sm:text-3xl ${
              queue.isOpen === false
                ? "text-rose-500"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {queue.isOpen === false ? "Closed" : "Open"}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400 sm:text-sm">
            Clinic Status
          </p>
        </div>
      </div>
    </div>

  



{/* RIGHT — DOCTOR GLASS SCENE */}
<div className="relative flex min-h-[580px] items-center justify-center overflow-visible lg:min-h-[700px]">

  {/* Soft ambient glow — kept behind the panels */}
  <div className="pointer-events-none absolute left-1/2 top-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-400/20 blur-[100px] dark:bg-blue-400/10 sm:h-[520px] sm:w-[520px]" />

  {/* Rotating gradient border with a white glass surface in both themes */}
  <div className="pointer-events-none absolute left-1/2 top-1/2 h-[470px] w-[470px] -translate-x-1/2 -translate-y-1/2 rotate-3 rounded-[3rem] bg-[conic-gradient(from_0deg,#60a5fa,#22d3ee,#a78bfa,#60a5fa)] p-[2px] animate-[spin_18s_linear_infinite] shadow-[0_0_28px_rgba(59,130,246,0.18)] dark:shadow-[0_0_24px_rgba(96,165,250,0.14)] sm:h-[530px] sm:w-[530px]">
    <div className="h-full w-full rounded-[calc(3rem-2px)] border border-white bg-white/90 backdrop-blur-xl dark:border-white dark:bg-white/90" />
  </div>

  {/* Offset glass panel — subtle white in both themes */}
  <div className="pointer-events-none absolute left-1/2 top-1/2 h-[450px] w-[450px] -translate-x-1/2 -translate-y-1/2 -rotate-3 rounded-[2.7rem] border border-white/80 bg-white/35 shadow-[0_18px_55px_rgba(37,99,235,0.10)] dark:border-white/80 dark:bg-white/35 dark:shadow-[0_12px_45px_rgba(0,0,0,0.22)] sm:h-[510px] sm:w-[510px]" />

  {/* Small floating glass details */}
  <div className="pointer-events-none absolute right-5 top-16 h-20 w-20 rotate-12 rounded-3xl border border-white/70 bg-white/35 shadow-lg backdrop-blur-md dark:border-white/15 dark:bg-white/[0.06]" />
  <div className="pointer-events-none absolute bottom-14 left-5 h-16 w-16 -rotate-12 rounded-2xl border border-blue-300/40 bg-blue-200/20 shadow-lg backdrop-blur-md dark:border-white/15 dark:bg-white/[0.04]" />

  {/* Doctor video — stays in the right-side hero area */}
  <video
    autoPlay
    muted
    loop
    playsInline
    preload="auto"
    className="ml-90 relative z-10 h-[500px] w-[500px] max-w-full object-contain sm:h-[580px] sm:w-[580px] lg:h-[650px] lg:w-[650px]"
  >
    <source
      src="/videos/hero-doctor-intro-final.webm"
      type="video/webm"
    />
  </video>

</div>
  </div>
</section>


    
      {/* ABOUT OUR CLINIC */}
          {/* About */}
      <section
        id="about"
        data-character-action="stop"
        className="clinic-about-section scroll-mt-24 overflow-hidden bg-slate-50 py-20 dark:bg-slate-950 sm:py-28"
      >
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="grid items-center gap-14 lg:grid-cols-2 lg:gap-20">

            {/* Left: Clinic image */}
            <div className="about-image-reveal relative mx-auto w-full max-w-xl">
              <div className="absolute -left-5 -top-5 h-32 w-32 rounded-full bg-blue-200/60 blur-3xl dark:bg-blue-600/20" />

              <div className="relative overflow-hidden rounded-[2rem] border border-white bg-white p-2 shadow-[0_30px_80px_rgba(30,64,175,0.14)] dark:border-slate-800 dark:bg-slate-900">
                <div className="relative h-[350px] overflow-hidden rounded-[1.6rem] sm:h-[440px]">
                  <Image
                    src="/images/blood-collection.jpg"
                    alt="Blood collection service at the clinic"
                    fill
                    sizes="(max-width: 1024px) 100vw, 576px"
                    loading="eager"
                    className="object-cover"
                  />

                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />

                  <div className="absolute bottom-6 left-6 right-6">
                    <Badge className="border border-white/20 bg-white/15 px-3 py-1.5 text-white backdrop-blur-md hover:bg-white/20">
                      Patient-focused healthcare
                    </Badge>

                    <h3 className="mt-3 max-w-sm text-2xl font-bold leading-tight text-white sm:text-3xl">
                      Care, comfort and attention at every step.
                    </h3>
                  </div>
                </div>
              </div>

              {/* Floating information card */}
              <Card className="about-floating-card absolute -bottom-8 -right-2 z-10 w-[230px] rounded-2xl border border-blue-100 bg-white/95 shadow-xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/95 sm:-right-8 sm:w-[260px]">
                <CardContent className="flex items-center gap-4 p-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-300">
                    <HeartPulse className="h-6 w-6" />
                  </div>

                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Your health matters
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      A patient-first approach
                    </p>
                  </div>
                </CardContent>
              </Card>

              <div className="absolute -bottom-12 -left-8 -z-0 h-32 w-32 rounded-full border-[18px] border-blue-100/70 dark:border-blue-950/60" />
            </div>

            {/* Right: About content */}
            <div className="about-content-reveal relative z-10 pt-5 lg:pt-0">
              <Badge
                variant="outline"
                className="rounded-full border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold tracking-[0.15em] text-blue-700 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300"
              >
                ABOUT OUR CLINIC
              </Badge>

              <h2 className="mt-6 text-3xl font-extrabold leading-[1.2] tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-[46px]">
                Healthcare That Puts
                <span className="block text-blue-600 dark:text-blue-400">
                  You First.
                </span>
              </h2>

              <p className="mt-6 text-base leading-8 text-slate-600 dark:text-slate-300">
                At{" "}
                <span className="font-semibold text-slate-900 dark:text-white">
                  {clinic.name}
                </span>
                , we believe that every patient deserves attention, care and a
                comfortable healthcare experience. Our focus is on making your
                visit organized, convenient and patient-friendly.
              </p>

              <p className="mt-4 text-sm leading-7 text-slate-500 dark:text-slate-400">
                From consultation to available clinic services, we aim to make
                your healthcare journey simpler.
              </p>

              {/* Feature cards */}
              <div className="mt-9 grid gap-4 sm:grid-cols-2">
                <Card className="about-feature-card rounded-2xl border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-900">
                  <CardContent className="flex items-start gap-3 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-300">
                      <Stethoscope className="h-5 w-5" />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Professional Care
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Consultation with our clinic&apos;s medical professional.
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="about-feature-card rounded-2xl border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-900">
                  <CardContent className="flex items-start gap-3 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600 dark:bg-cyan-950 dark:text-cyan-300">
                      <Clock3 className="h-5 w-5" />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Organized Visits
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        A smoother appointment and queue experience.
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="about-feature-card rounded-2xl border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-900">
                  <CardContent className="flex items-start gap-3 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
                      <ShieldCheck className="h-5 w-5" />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Patient First
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Your comfort and experience matter to us.
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="about-feature-card rounded-2xl border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-900">
                  <CardContent className="flex items-start gap-3 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-300">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Easy Booking
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Request your appointment online with ease.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
              </div>
            </div>
          </div>
      </section>

    {/* Doctor */}

{/* Doctor */}
<section
  id="doctor"
  data-character-action="consult"
  className="doctor-section relative scroll-mt-24 overflow-hidden bg-slate-50 py-24 transition-colors duration-500 dark:bg-slate-950"
>
  {/* Background decoration */}
  <div className="pointer-events-none absolute -left-32 top-20 h-72 w-72 rounded-full bg-blue-400/10 blur-3xl dark:bg-blue-500/10" />
  <div className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl dark:bg-cyan-500/10" />

  <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
    {/* Heading */}
    <div className="mx-auto max-w-2xl text-center">
      <Badge
        variant="outline"
        className="rounded-full border-blue-200 bg-blue-50 px-4 py-1.5 text-blue-700 dark:border-blue-400/20 dark:bg-blue-500/10 dark:text-blue-300"
      >
        <HeartPulse className="mr-2 h-3.5 w-3.5" />
        MEET YOUR DOCTOR
      </Badge>

      <h2 className="mt-6 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl">
        Your Health Deserves
        <span className="block bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-transparent">
          Professional Care.
        </span>
      </h2>

      <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-600 dark:text-slate-400 sm:text-base">
        Meet the medical professional dedicated to providing
        thoughtful consultation and patient-focused care.
      </p>
    </div>

    {/* Doctor profile card */}
    <Card className="doctor-card group mx-auto mt-14 max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white/90 shadow-xl shadow-blue-950/5 backdrop-blur-xl transition-all duration-500 hover:-translate-y-1 hover:shadow-2xl hover:shadow-blue-900/10 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-black/20">
      <CardContent className="grid gap-0 p-0 md:grid-cols-[0.9fr_1.1fr]">
        {/* Doctor visual */}
        <div className="doctor-visual relative flex min-h-[340px] items-center justify-center overflow-hidden bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 p-10 md:min-h-[440px]">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/15" />
          <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full border border-white/15" />

          <div className="absolute left-8 top-8 rounded-2xl border border-white/20 bg-white/10 p-3 text-white/90 backdrop-blur-md">
            <HeartPulse className="h-6 w-6" />
          </div>

          <div className="doctor-avatar relative z-10 flex h-44 w-44 items-center justify-center rounded-full border border-white/30 bg-white/15 shadow-2xl shadow-blue-950/20 backdrop-blur-xl sm:h-52 sm:w-52">
            <div className="flex h-36 w-36 items-center justify-center rounded-full border border-white/30 bg-white/20 sm:h-44 sm:w-44">
              <Stethoscope
                className="h-20 w-20 text-white sm:h-24 sm:w-24"
                strokeWidth={1.2}
              />
            </div>
          </div>

          {/* Floating badge */}
          <div className="doctor-float absolute bottom-8 right-6 flex items-center gap-3 rounded-2xl border border-white/30 bg-white/95 px-4 py-3 shadow-xl dark:bg-slate-950/90">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
              <ShieldCheck className="h-5 w-5" />
            </div>

            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Patient Focused
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Professional Care
              </p>
            </div>
          </div>
        </div>

        {/* Doctor information */}
        <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-14">
          <Badge className="w-fit rounded-full bg-blue-600/10 px-3 py-1 text-blue-700 hover:bg-blue-600/10 dark:bg-blue-500/15 dark:text-blue-300">
            <Stethoscope className="mr-2 h-3.5 w-3.5" />
            CONSULTING DOCTOR
          </Badge>

          <h3 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {clinic.doctorName || "Our Medical Professional"}
          </h3>

          <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-400">
            Providing patient-focused consultation and professional
            medical guidance. Our clinic is committed to making your
            healthcare experience more accessible and convenient.
          </p>

          {/* Highlights */}
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 transition-colors dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                <HeartPulse className="h-5 w-5" />
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Patient Care
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Focused on your healthcare needs.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 transition-colors dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                <Award className="h-5 w-5" />
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Medical Guidance
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Professional consultation.
                </p>
              </div>
            </div>
          </div>

          {/* Services count */}
          <div className="mt-7 flex items-center gap-3 border-t border-slate-200 pt-6 dark:border-slate-800">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
              <CalendarCheck className="h-5 w-5" />
            </div>

            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {services.length} Services Available
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Explore our clinic services.
              </p>
            </div>
          </div>

          {/* Booking button */}
          <Button
            type="button"
            disabled={!queue.onlineEnabled}
            onClick={() => setBookingOpen(true)}
            className="mt-8 h-12 w-full rounded-xl bg-blue-600 font-semibold text-white shadow-lg shadow-blue-600/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-blue-600/30 disabled:cursor-not-allowed disabled:opacity-50 sm:w-fit sm:px-7"
          >
            <a href="#services" className="flex items-center gap-2">
              View Services
            </a>
            <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Button>

          {!queue.onlineEnabled && (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Online booking is currently unavailable.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  </div>
</section>


      {/* Services */}
      <section
        id="services"
        className="relative isolate overflow-hidden bg-gradient-to-br from-slate-100 via-blue-50 to-slate-100 py-20 dark:from-slate-950 dark:via-slate-900 dark:to-blue-950/30 sm:py-24"
      >
        <div className="pointer-events-none absolute -left-24 top-16 h-80 w-80 rounded-full bg-blue-400/20 blur-[100px]" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-cyan-400/20 blur-[100px]" />

        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <div className="rounded-[2rem] border border-white/70 bg-white/30 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.10)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/[0.06] dark:shadow-[0_24px_80px_rgba(0,0,0,0.25)] sm:p-10 lg:p-12">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <Badge className="mb-4 border border-blue-300/50 bg-blue-500/10 px-4 py-1.5 text-blue-700 hover:bg-blue-500/10 dark:border-blue-300/20 dark:text-blue-300">
                Our Services
              </Badge>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                Medical Services
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-300">
                Professional care and medical support focused on your health
                and well-being.
              </p>
            </div>

            {services.length > 0 ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {services.map((service, index) => {
                  const serviceName =
                    typeof service === "string"
                      ? service
                      : service.name ||
                        service.title ||
                        service.serviceName ||
                        "Medical Service";

                  const serviceDescription =
                    typeof service === "object"
                      ? service.description ||
                        service.details ||
                        "Professional medical care tailored to your needs."
                      : "Professional medical care tailored to your needs.";

                  return (
                    <Card
                      key={service.id || `${serviceName}-${index}`}
                      className="group relative overflow-hidden rounded-3xl border border-white/80 bg-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_12px_35px_rgba(15,23,42,0.07)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1.5 hover:border-blue-300/70 hover:bg-white/40 hover:shadow-[0_22px_50px_rgba(37,99,235,0.14)] dark:border-white/15 dark:bg-white/[0.055] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_12px_35px_rgba(0,0,0,0.2)] dark:hover:border-blue-400/30 dark:hover:bg-white/[0.09]"
                    >
                      <CardContent className="relative p-7">
                        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-300/50 bg-blue-500/10 text-blue-600 shadow-inner shadow-white/70 transition-all duration-300 group-hover:scale-110 group-hover:bg-blue-600 group-hover:text-white dark:border-blue-300/20 dark:bg-blue-400/10 dark:text-blue-300 dark:shadow-none dark:group-hover:bg-blue-500">
                          <HeartPulse className="h-7 w-7" />
                        </div>
                        <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                          {serviceName}
                        </h3>
                        <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
                          {serviceDescription}
                        </p>
                        <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400">
                          <CheckCircle2 className="h-4 w-4" />
                          Professional Care
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-3xl border border-white/70 bg-white/20 px-6 py-12 text-center backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04]">
                <HeartPulse className="mx-auto mb-4 h-10 w-10 text-blue-500" />
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  Services Coming Soon
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Our clinic services will be listed here shortly.
                </p>
              </div>
            )}

         
         </div>
        </div>
      </section>

      {/* Contact */}
      <section
        id="contact"
        className="relative isolate overflow-hidden bg-gradient-to-br from-slate-100 via-blue-50 to-white py-20 dark:from-slate-950 dark:via-slate-900 dark:to-blue-950/30 sm:py-24"
      >
        <div className="pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-blue-400/20 blur-[100px]" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-cyan-400/20 blur-[100px]" />

        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <div className="rounded-[2rem] border border-white/70 bg-white/30 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.10)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/[0.06] dark:shadow-[0_24px_80px_rgba(0,0,0,0.25)] sm:p-10 lg:p-12">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <Badge className="mb-4 border border-blue-300/50 bg-blue-500/10 px-4 py-1.5 text-blue-700 hover:bg-blue-500/10 dark:border-blue-300/20 dark:text-blue-300">
                Get In Touch
              </Badge>

              <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                We&apos;re Here to Help
              </h2>

              <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-300">
                Have a question or need assistance? Contact our clinic and
                we&apos;ll be happy to help.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {/* Phone */}
              <a
                href={
                  clinic.phone
                    ? `tel:${clinic.phone.replace(/[^\d+]/g, "")}`
                    : undefined
                }
                className="group rounded-3xl border border-white/80 bg-white/25 p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_12px_35px_rgba(15,23,42,0.07)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 hover:border-blue-300/70 hover:bg-white/40 dark:border-white/15 dark:bg-white/[0.055] dark:shadow-[0_12px_35px_rgba(0,0,0,0.2)] dark:hover:border-blue-400/30 dark:hover:bg-white/[0.09]"
              >
                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-300/50 bg-blue-500/10 text-blue-600 transition-all duration-300 group-hover:bg-blue-600 group-hover:text-white dark:border-blue-300/20 dark:text-blue-300 dark:group-hover:bg-blue-500">
                  <Phone className="h-6 w-6" />
                </div>

                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Call Us
                </h3>

                <p className="mt-2 break-words text-sm text-slate-600 dark:text-slate-300">
                  {clinic.phone || "Phone number not available"}
                </p>

                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400">
                  Contact Clinic
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </a>

              {/* Email */}
              <a
                href={clinic.email ? `mailto:${clinic.email}` : undefined}
                className="group rounded-3xl border border-white/80 bg-white/25 p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_12px_35px_rgba(15,23,42,0.07)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 hover:border-blue-300/70 hover:bg-white/40 dark:border-white/15 dark:bg-white/[0.055] dark:shadow-[0_12px_35px_rgba(0,0,0,0.2)] dark:hover:border-blue-400/30 dark:hover:bg-white/[0.09]"
              >
                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-300/50 bg-blue-500/10 text-blue-600 transition-all duration-300 group-hover:bg-blue-600 group-hover:text-white dark:border-blue-300/20 dark:text-blue-300 dark:group-hover:bg-blue-500">
                  <Mail className="h-6 w-6" />
                </div>

                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Email Us
                </h3>

                <p className="mt-2 break-all text-sm text-slate-600 dark:text-slate-300">
                  {clinic.email || "Email address not available"}
                </p>

                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400">
                  Send an Email
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </a>

              {/* Address */}
              <div className="group rounded-3xl border border-white/80 bg-white/25 p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_12px_35px_rgba(15,23,42,0.07)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 hover:border-blue-300/70 hover:bg-white/40 dark:border-white/15 dark:bg-white/[0.055] dark:shadow-[0_12px_35px_rgba(0,0,0,0.2)] dark:hover:border-blue-400/30 dark:hover:bg-white/[0.09]"
              >
                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-300/50 bg-blue-500/10 text-blue-600 transition-all duration-300 group-hover:bg-blue-600 group-hover:text-white dark:border-blue-300/20 dark:text-blue-300 dark:group-hover:bg-blue-500">
                  <MapPin className="h-6 w-6" />
                </div>

                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Visit Our Clinic
                </h3>

                <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">
                  {clinic.address || "Clinic address not available"}
                </p>

                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400">
                  Clinic Location
                  <MapPin className="h-4 w-4" />
                </span>
              </div>
            </div>

        
          </div>
        </div>
      </section>
<div className="border-t border-slate-200/50 px-5 py-6 text-center dark:border-white/10">
  <p className="text-sm text-slate-500 dark:text-slate-400">
    © {new Date().getFullYear()} {clinic.clinicName || "Clinic"}. All rights reserved.
  </p>

  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
    Designed & Developed with{" "}
    <span className="font-semibold text-blue-600 dark:text-blue-400">
      Queuely
    </span>
    {" "}— Smart Clinic Queue Management
  </p>
</div>

{/* Booking Modal */}
{bookingOpen && (
  <BookingModal
    clinic={clinic}
    onClose={() => setBookingOpen(false)}
    onOpenTracking={(code) => {
      setBookingOpen(false);
      setTrackingInitialCode(code);
      setTrackingOpen(true);
    }}
  />
)}

{/* Tracking Modal */}
{trackingOpen && (
  <TrackingModal
    key={trackingInitialCode}
    clinic={clinic}
    initialCode={trackingInitialCode}
    onClose={() => {
      setTrackingOpen(false);
      setTrackingInitialCode("");
    }}
  />
)}

</main>
  );
}



