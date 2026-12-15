"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const EMPTY_FORM = {
  planName: "",
  description: "",
  monthlyPrice: "0",
  yearlyPrice: "0",
};

function formatPrice(value) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function StatCard({ title, value, detail, icon, glow, iconStyle, index }) {
  return (
    <article
      style={{ animationDelay: `${index * 100}ms` }}
      className="group relative isolate min-h-[165px] overflow-hidden rounded-[26px] border border-white/80 bg-white/55 p-6 shadow-[0_12px_40px_rgba(35,75,140,0.07),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_20px_45px_rgba(35,75,140,0.12)] animate-[fadeUp_750ms_ease_both]"
    >
      <div
        className={`pointer-events-none absolute -right-12 -top-16 -z-10 h-44 w-44 rounded-full bg-gradient-to-br ${glow} blur-3xl transition-transform duration-700 group-hover:scale-150`}
      />
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-500">{title}</span>
        <span
          className={`flex h-11 w-11 items-center justify-center rounded-2xl border text-xl ${iconStyle}`}
        >
          {icon}
        </span>
      </div>
      <div className="mt-6 text-[36px] font-bold leading-none tracking-tight text-[#142344]">
        {value}
      </div>
      <p className="mt-3 text-xs font-medium text-slate-400">{detail}</p>
    </article>
  );
}

export default function PlansClient({ initialPlans = [] }) {
  const router = useRouter();

  const [plans, setPlans] = useState(initialPlans);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [changingStatus, setChangingStatus] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const activePlans = plans.filter(
    (plan) => Number(plan.isActive) === 1,
  ).length;
  const inactivePlans = plans.length - activePlans;

  function openCreateModal() {
    setEditingPlan(null);
    setForm(EMPTY_FORM);
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function openEditModal(plan) {
    setEditingPlan(plan);
    setForm({
      planName: plan.planName || "",
      description: plan.description || "",
      monthlyPrice: String(plan.monthlyPrice ?? 0),
      yearlyPrice: String(plan.yearlyPrice ?? 0),
    });
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false);
    setEditingPlan(null);
    setError("");
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const payload = {
      planName: form.planName.trim(),
      description: form.description.trim(),
      monthlyPrice: form.monthlyPrice,
      yearlyPrice: form.yearlyPrice,
    };

    if (!payload.planName) {
      setError("Plan name is required.");
      return;
    }

    if (
      payload.monthlyPrice === "" ||
      payload.yearlyPrice === "" ||
      !Number.isFinite(Number(payload.monthlyPrice)) ||
      !Number.isFinite(Number(payload.yearlyPrice)) ||
      Number(payload.monthlyPrice) < 0 ||
      Number(payload.yearlyPrice) < 0
    ) {
      setError("Enter valid monthly and yearly prices.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/super-admin/plans", {
        method: editingPlan ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingPlan ? { ...payload, planId: editingPlan.id } : payload,
        ),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to save the plan.");
      }

      setSuccess(result.message || "Plan saved successfully.");
      setModalOpen(false);
      setEditingPlan(null);

      const refreshResponse = await fetch("/api/super-admin/plans", {
        cache: "no-store",
      });

      if (refreshResponse.ok) {
        const refreshed = await refreshResponse.json();
        setPlans(Array.isArray(refreshed.plans) ? refreshed.plans : []);
      }

      router.refresh();
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePlanStatus(plan) {
    const isActive = Number(plan.isActive) === 1;
    const nextStatus = !isActive;

    if (Number(plan.id) === 1 && !nextStatus) {
      setError("The Free Trial plan cannot be deactivated.");
      return;
    }

    const action = nextStatus ? "activate" : "deactivate";
    if (
      !window.confirm(`Are you sure you want to ${action} "${plan.planName}"?`)
    ) {
      return;
    }

    setChangingStatus(plan.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/super-admin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id, isActive: nextStatus }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || `Unable to ${action} this plan.`);
      }

      setPlans((current) =>
        current.map((item) =>
          item.id === plan.id
            ? { ...item, isActive: nextStatus ? 1 : 0 }
            : item,
        ),
      );

      setSuccess(result.message || `Plan ${action}d successfully.`);
      router.refresh();
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setChangingStatus(null);
    }
  }

  const stats = [
    {
      title: "Total Plans",
      value: plans.length,
      detail: "All subscription plans",
      icon: "◈",
      glow: "from-blue-400/20 to-blue-500/5",
      iconStyle: "border-blue-200/60 bg-blue-500/10 text-blue-600",
    },
    {
      title: "Active Plans",
      value: activePlans,
      detail: "Available for clinics",
      icon: "✓",
      glow: "from-emerald-400/20 to-emerald-500/5",
      iconStyle: "border-emerald-200/60 bg-emerald-500/10 text-emerald-600",
    },
    {
      title: "Inactive Plans",
      value: inactivePlans,
      detail: "Not available for new subscriptions",
      icon: "◷",
      glow: "from-orange-400/20 to-orange-500/5",
      iconStyle: "border-orange-200/60 bg-orange-500/10 text-orange-600",
    },
  ];

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-5 animate-[fadeUp_700ms_ease_both] sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            PLATFORM MANAGEMENT
          </span>
          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            Plans &amp; Pricing
          </h1>
          <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-500">
            Create subscription plans and manage pricing for your Queuely
            clinics.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="flex min-h-12 w-fit items-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-[0_8px_25px_rgba(37,99,235,0.22)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-[0_12px_30px_rgba(37,99,235,0.28)]"
        >
          <span className="text-xl leading-none">+</span>
          Create New Plan
        </button>
      </section>

      {error && !modalOpen && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/80 px-5 py-3 text-sm font-medium text-red-700"
        >
          {error}
          <button
            type="button"
            onClick={() => setError("")}
            className="ml-3 font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-5 py-3 text-sm font-medium text-emerald-700"
        >
          {success}
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="ml-3 font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        {stats.map((stat, index) => (
          <StatCard key={stat.title} {...stat} index={index} />
        ))}
      </section>

      <section
        style={{ animationDelay: "420ms" }}
        className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl animate-[fadeUp_800ms_ease_both] sm:p-8"
      >
        <div className="mb-7 flex items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold tracking-[0.22em] text-blue-500">
              PRICING DIRECTORY
            </span>
            <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
              Available Subscription Plans
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Manage plan details, pricing and availability.
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/70 text-xl text-blue-500">
            ◈
          </span>
        </div>

        {plans.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
            {plans.map((plan, index) => {
              const active = Number(plan.isActive) === 1;
              const isFreeTrial = Number(plan.id) === 1;

              return (
                <article
                  key={plan.id}
                  style={{ animationDelay: `${index * 100}ms` }}
                  className="group relative overflow-hidden rounded-[25px] border border-white/90 bg-white/65 p-6 shadow-[0_10px_35px_rgba(35,75,140,0.06)] transition-all duration-500 hover:-translate-y-1 hover:bg-white/90 hover:shadow-[0_18px_40px_rgba(35,75,140,0.11)] animate-[fadeUp_700ms_ease_both]"
                >
                  <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-gradient-to-br from-blue-300/20 to-cyan-300/10 blur-3xl transition-transform duration-700 group-hover:scale-125" />

                  <div className="relative flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-3 py-1 text-[10px] font-bold ${active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-600"}`}
                        >
                          {active ? "ACTIVE" : "INACTIVE"}
                        </span>
                        {isFreeTrial && (
                          <span className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-[10px] font-bold text-violet-700">
                            DEFAULT TRIAL
                          </span>
                        )}
                      </div>
                      <h3 className="break-words text-xl font-bold text-[#172b4d]">
                        {plan.planName}
                      </h3>
                      <p className="mt-2 min-h-10 text-sm leading-6 text-slate-500">
                        {plan.description || "No plan description provided."}
                      </p>
                    </div>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/80 text-xl text-blue-600">
                      ✦
                    </span>
                  </div>

                  <div className="relative my-6 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-blue-100/70 bg-blue-50/45 p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Monthly
                      </p>
                      <p className="mt-2 break-words text-lg font-bold text-[#142344]">
                        {formatPrice(plan.monthlyPrice)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-cyan-100/70 bg-cyan-50/45 p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Yearly
                      </p>
                      <p className="mt-2 break-words text-lg font-bold text-[#142344]">
                        {formatPrice(plan.yearlyPrice)}
                      </p>
                    </div>
                  </div>

                  <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-blue-100/70 pt-5">
                    <span className="text-[10px] font-medium text-slate-400">
                      PLAN ID: {plan.id}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(plan)}
                        className="rounded-xl border border-blue-200 bg-white/80 px-4 py-2 text-xs font-bold text-blue-600 transition hover:border-blue-300 hover:bg-blue-50"
                      >
                        Edit Plan
                      </button>
                      <button
                        type="button"
                        disabled={isFreeTrial || changingStatus === plan.id}
                        onClick={() => togglePlanStatus(plan)}
                        title={
                          isFreeTrial
                            ? "The Free Trial plan must remain active."
                            : ""
                        }
                        className={`rounded-xl border px-4 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${active ? "border-orange-200 bg-orange-50/80 text-orange-700 hover:bg-orange-100" : "border-emerald-200 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100"}`}
                      >
                        {changingStatus === plan.id
                          ? "Please wait..."
                          : active
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-blue-200 bg-white/35 px-5 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 text-2xl text-blue-500">
              ◈
            </span>
            <h3 className="mt-4 text-sm font-bold text-[#172b4d]">
              No plans found
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              Create your first subscription plan to get started.
            </p>
          </div>
        )}
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400">
        <span className="font-bold text-blue-500/70">QUEUELY</span>
        <span>SMART CLINIC QUEUE MANAGEMENT</span>
      </footer>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-900/25 px-4 py-8 backdrop-blur-md"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section className="my-auto w-full max-w-[560px] overflow-hidden rounded-[28px] border border-white/90 bg-white/90 shadow-[0_30px_100px_rgba(20,50,100,0.22)] backdrop-blur-2xl animate-[fadeUp_350ms_ease_both]">
            <div className="border-b border-blue-100/70 bg-gradient-to-r from-white/90 via-blue-50/70 to-cyan-50/60 px-6 py-5 sm:px-8">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold tracking-[0.2em] text-blue-500">
                    PLAN CONFIGURATION
                  </span>
                  <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
                    {editingPlan ? "Edit Subscription Plan" : "Create New Plan"}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Set the plan details and billing prices.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  aria-label="Close dialog"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white bg-white/80 text-xl text-slate-500 transition hover:bg-white hover:text-blue-600"
                >
                  ×
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-5 px-6 py-6 sm:px-8"
            >
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700"
                >
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="planName"
                  className="mb-2 block text-xs font-bold text-slate-600"
                >
                  Plan Name
                </label>
                <input
                  id="planName"
                  name="planName"
                  value={form.planName}
                  onChange={updateField}
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="e.g. Professional"
                  className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/80 px-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                />
              </div>

              <div>
                <label
                  htmlFor="description"
                  className="mb-2 block text-xs font-bold text-slate-600"
                >
                  Description
                </label>
                <textarea
                  id="description"
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  maxLength={500}
                  rows={3}
                  placeholder="Describe what this plan offers..."
                  className="w-full resize-y rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="monthlyPrice"
                    className="mb-2 block text-xs font-bold text-slate-600"
                  >
                    Monthly Price (PKR)
                  </label>
                  <input
                    id="monthlyPrice"
                    name="monthlyPrice"
                    type="number"
                    min="0"
                    max="999999999.99"
                    step="0.01"
                    value={form.monthlyPrice}
                    onChange={updateField}
                    required
                    className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/80 px-4 text-sm text-slate-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                  />
                </div>
                <div>
                  <label
                    htmlFor="yearlyPrice"
                    className="mb-2 block text-xs font-bold text-slate-600"
                  >
                    Yearly Price (PKR)
                  </label>
                  <input
                    id="yearlyPrice"
                    name="yearlyPrice"
                    type="number"
                    min="0"
                    max="999999999.99"
                    step="0.01"
                    value={form.yearlyPrice}
                    onChange={updateField}
                    required
                    className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/80 px-4 text-sm text-slate-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                  />
                </div>
              </div>

              {editingPlan && Number(editingPlan.id) === 1 && (
                <p className="rounded-xl border border-violet-100 bg-violet-50/70 px-4 py-3 text-xs leading-5 text-violet-700">
                  This is the default Free Trial plan. Its details can be
                  edited, but it cannot be deactivated.
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-blue-100/70 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="min-h-11 rounded-xl border border-slate-200 bg-white/80 px-5 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-11 rounded-xl bg-blue-600 px-6 text-sm font-bold text-white shadow-[0_5px_18px_rgba(37,99,235,0.2)] transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingPlan
                      ? "Save Changes"
                      : "Create Plan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <style jsx global>{`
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
