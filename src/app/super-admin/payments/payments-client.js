"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

const EMPTY_FORM = {
  subscriptionId: "",
  amount: "",
  paymentMethod: "cash",
  transactionReference: "",
  notes: "",
};

const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "easypaisa", label: "Easypaisa" },
  { value: "jazzcash", label: "JazzCash" },
];

function formatPrice(value) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Karachi",
  }).format(date);
}

function getMethodLabel(method) {
  return (
    PAYMENT_METHODS.find((item) => item.value === method)?.label ||
    method ||
    "Unknown"
  );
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

      <div className="mt-6 break-words text-[30px] font-bold leading-tight tracking-tight text-[#142344]">
        {value}
      </div>

      <p className="mt-3 text-xs font-medium text-slate-400">{detail}</p>
    </article>
  );
}

export default function PaymentsClient({
  initialPayments = [],
  initialSubscriptions = [],
}) {
  const router = useRouter();

  const [payments, setPayments] = useState(initialPayments);
  const [subscriptions] = useState(initialSubscriptions);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");

  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [receipt, setReceipt] = useState(null);

  const selectedSubscription = subscriptions.find(
    (item) => String(item.id) === form.subscriptionId,
  );

  const totalReceived = payments.reduce(
    (total, payment) => total + Number(payment.amount || 0),
    0,
  );

  const cashTotal = payments
    .filter((payment) => payment.paymentMethod === "cash")
    .reduce((total, payment) => total + Number(payment.amount || 0), 0);

  const bankTotal = payments
    .filter((payment) => payment.paymentMethod === "bank_transfer")
    .reduce((total, payment) => total + Number(payment.amount || 0), 0);

  const onlineTotal = payments
    .filter((payment) =>
      ["easypaisa", "jazzcash"].includes(payment.paymentMethod),
    )
    .reduce((total, payment) => total + Number(payment.amount || 0), 0);

  const filteredPayments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return payments.filter((payment) => {
      const matchesMethod =
        methodFilter === "all" || payment.paymentMethod === methodFilter;

      const searchable = [
        payment.clinicName,
        payment.planName,
        payment.transactionReference,
        payment.recordedBy,
        payment.id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return matchesMethod && (!query || searchable.includes(query));
    });
  }, [payments, search, methodFilter]);

  function openModal() {
    setForm(EMPTY_FORM);
    setError("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setError("");
  }

  function updateField(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  async function refreshPayments() {
    setRefreshing(true);

    try {
      const response = await fetch("/api/super-admin/payments", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to refresh payments.");
      }

      setPayments(Array.isArray(result.payments) ? result.payments : []);
      router.refresh();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedSubscription) {
      setError("Please select a clinic subscription.");
      return;
    }

    const amount = Number(form.amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 999999999.99 ||
      Number(amount.toFixed(2)) !== amount
    ) {
      setError("Enter a valid payment amount with up to 2 decimal places.");
      return;
    }

    const payload = {
      clinicId: String(selectedSubscription.clinic_id),
      subscriptionId: String(selectedSubscription.id),
      amount: form.amount,
      paymentMethod: form.paymentMethod,
      transactionReference: form.transactionReference.trim(),
      notes: form.notes.trim(),
    };

    setSaving(true);

    try {
      const response = await fetch("/api/super-admin/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to record payment.");
      }

      setModalOpen(false);
      setForm(EMPTY_FORM);
      setSuccess(result.message || "Payment recorded successfully.");

      await refreshPayments();

      setReceipt({
        paymentId: result.paymentId,
        clinicName: selectedSubscription.clinicName,
        planName: selectedSubscription.planName,
        amount,
        paymentMethod: form.paymentMethod,
        transactionReference: form.transactionReference.trim(),
        notes: form.notes.trim(),
      });
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  const stats = [
    {
      title: "Total Received",
      value: formatPrice(totalReceived),
      detail: "Total recorded subscription payments",
      icon: "₨",
      glow: "from-blue-400/20 to-blue-500/5",
      iconStyle: "border-blue-200/60 bg-blue-500/10 text-blue-600",
    },
    {
      title: "Payment Records",
      value: payments.length,
      detail: "All recorded transactions",
      icon: "◈",
      glow: "from-cyan-400/20 to-cyan-500/5",
      iconStyle: "border-cyan-200/60 bg-cyan-500/10 text-cyan-600",
    },
    {
      title: "Cash Received",
      value: formatPrice(cashTotal),
      detail: "Payments received in cash",
      icon: "₨",
      glow: "from-emerald-400/20 to-emerald-500/5",
      iconStyle: "border-emerald-200/60 bg-emerald-500/10 text-emerald-600",
    },
    {
      title: "Bank & Online",
      value: formatPrice(bankTotal + onlineTotal),
      detail: "Bank transfer, Easypaisa and JazzCash",
      icon: "↗",
      glow: "from-violet-400/20 to-violet-500/5",
      iconStyle: "border-violet-200/60 bg-violet-500/10 text-violet-600",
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
            Payment Records
          </h1>

          <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-500">
            Track subscription payments received from your Queuely clinics.
          </p>
        </div>

        <button
          type="button"
          onClick={openModal}
          disabled={subscriptions.length === 0}
          title={
            subscriptions.length === 0
              ? "No subscriptions available."
              : "Record a subscription payment"
          }
          className="flex min-h-12 w-fit items-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-[0_8px_25px_rgba(37,99,235,0.22)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-[0_12px_30px_rgba(37,99,235,0.28)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="text-xl leading-none">+</span>
          Record Payment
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

      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 2xl:grid-cols-4">
        {stats.map((stat, index) => (
          <StatCard key={stat.title} {...stat} index={index} />
        ))}
      </section>

      <section
        style={{ animationDelay: "420ms" }}
        className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl animate-[fadeUp_800ms_ease_both] sm:p-8"
      >
        <div className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <span className="text-[10px] font-bold tracking-[0.22em] text-blue-500">
              TRANSACTION DIRECTORY
            </span>

            <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
              Subscription Payment History
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              View and search payments recorded by the Super Admin.
            </p>
          </div>

          <button
            type="button"
            onClick={refreshPayments}
            disabled={refreshing}
            className="flex min-h-10 w-fit items-center gap-2 rounded-xl border border-blue-200 bg-white/80 px-4 py-2 text-xs font-bold text-blue-600 transition hover:bg-blue-50 disabled:opacity-50"
          >
            <span>{refreshing ? "↻" : "⟳"}</span>
            {refreshing ? "Refreshing..." : "Refresh Records"}
          </button>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_220px]">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search clinic, plan, reference or recorder..."
            className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/75 px-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
          />

          <select
            value={methodFilter}
            onChange={(event) => setMethodFilter(event.target.value)}
            className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/75 px-4 text-sm text-slate-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
          >
            <option value="all">All Payment Methods</option>
            {PAYMENT_METHODS.map((method) => (
              <option key={method.value} value={method.value}>
                {method.label}
              </option>
            ))}
          </select>
        </div>

        {filteredPayments.length > 0 ? (
          <div className="overflow-x-auto rounded-2xl border border-blue-100/70 bg-white/45">
            <table className="w-full min-w-[1050px] border-collapse text-left">
              <thead>
                <tr className="border-b border-blue-100/80 bg-blue-50/55">
                  {[
                    "RECORD",
                    "CLINIC",
                    "SUBSCRIPTION",
                    "AMOUNT",
                    "METHOD",
                    "REFERENCE",
                    "PAYMENT DATE",
                    "RECORDED BY",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="px-4 py-4 text-[10px] font-bold tracking-wider text-slate-500"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredPayments.map((payment) => (
                  <tr
                    key={payment.id}
                    className="border-b border-blue-50 transition last:border-0 hover:bg-blue-50/35"
                  >
                    <td className="px-4 py-4 text-xs font-bold text-blue-600">
                      #{payment.id}
                    </td>

                    <td className="px-4 py-4">
                      <p className="text-sm font-bold text-[#172b4d]">
                        {payment.clinicName}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        Clinic ID: {payment.clinicId}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <p className="text-sm font-semibold text-slate-700">
                        {payment.planName}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        Subscription #{payment.subscriptionId}
                      </p>
                    </td>

                    <td className="px-4 py-4 text-sm font-bold text-[#142344]">
                      {formatPrice(payment.amount)}
                    </td>

                    <td className="px-4 py-4">
                      <span className="inline-flex rounded-full border border-blue-100 bg-blue-50/70 px-3 py-1.5 text-[10px] font-bold text-blue-700">
                        {getMethodLabel(payment.paymentMethod)}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-600">
                      {payment.transactionReference || "—"}
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-600">
                      {formatDate(payment.paymentDate)}
                    </td>

                    <td className="px-4 py-4 text-xs font-medium text-slate-600">
                      {payment.recordedBy || "Unknown"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-blue-200 bg-white/35 px-5 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 text-2xl text-blue-500">
              ◈
            </span>

            <h3 className="mt-4 text-sm font-bold text-[#172b4d]">
              {payments.length === 0
                ? "No payment records yet"
                : "No matching payments"}
            </h3>

            <p className="mt-2 max-w-sm text-xs leading-6 text-slate-400">
              {payments.length === 0
                ? "Subscription payments recorded by the Super Admin will appear here."
                : "Try changing your search or payment method filter."}
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
          <span>
            Showing {filteredPayments.length} of {payments.length} records
          </span>

          <span>
            Cash: {formatPrice(cashTotal)} · Bank: {formatPrice(bankTotal)} ·
            Online: {formatPrice(onlineTotal)}
          </span>
        </div>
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
                    PAYMENT ENTRY
                  </span>

                  <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
                    Record Subscription Payment
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Record a payment received from a Queuely clinic.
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
                  htmlFor="subscriptionId"
                  className="mb-2 block text-xs font-bold text-slate-600"
                >
                  Clinic Subscription
                </label>

                <select
                  id="subscriptionId"
                  name="subscriptionId"
                  value={form.subscriptionId}
                  onChange={updateField}
                  required
                  className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/80 px-4 text-sm text-slate-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                >
                  <option value="">Select a clinic subscription</option>

                  {subscriptions.map((subscription) => (
                    <option
                      key={subscription.id}
                      value={String(subscription.id)}
                    >
                      {subscription.clinicName} — {subscription.planName} (
                      {subscription.status})
                    </option>
                  ))}
                </select>
              </div>

              {selectedSubscription && (
                <div className="rounded-2xl border border-blue-100 bg-blue-50/55 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Selected Clinic
                      </p>
                      <p className="mt-1 text-sm font-bold text-[#172b4d]">
                        {selectedSubscription.clinicName}
                      </p>
                    </div>

                    <span className="rounded-full border border-blue-200 bg-white/80 px-3 py-1 text-[10px] font-bold text-blue-700">
                      {selectedSubscription.status}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-blue-100 pt-3">
                    <div>
                      <p className="text-[10px] text-slate-400">Plan</p>
                      <p className="mt-1 text-xs font-semibold text-slate-700">
                        {selectedSubscription.planName}
                      </p>
                    </div>

                    <div>
                      <p className="text-[10px] text-slate-400">
                        Subscription Amount
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-700">
                        {formatPrice(selectedSubscription.amount)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="amount"
                  className="mb-2 block text-xs font-bold text-slate-600"
                >
                  Amount Received (PKR)
                </label>

                <input
                  id="amount"
                  name="amount"
                  type="number"
                  min="0.01"
                  max="999999999.99"
                  step="0.01"
                  value={form.amount}
                  onChange={updateField}
                  required
                  placeholder="Enter received amount"
                  className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/80 px-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                />
              </div>

              <div>
                <label
                  htmlFor="paymentMethod"
                  className="mb-2 block text-xs font-bold text-slate-600"
                >
                  Payment Method
                </label>

                <select
                  id="paymentMethod"
                  name="paymentMethod"
                  value={form.paymentMethod}
                  onChange={updateField}
                  required
                  className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/80 px-4 text-sm text-slate-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method.value} value={method.value}>
                      {method.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="transactionReference"
                  className="mb-2 block text-xs font-bold text-slate-600"
                >
                  Transaction Reference{" "}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>

                <input
                  id="transactionReference"
                  name="transactionReference"
                  value={form.transactionReference}
                  onChange={updateField}
                  maxLength={150}
                  placeholder="Enter transaction ID or reference"
                  className="min-h-12 w-full rounded-xl border border-blue-100 bg-white/80 px-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                />
              </div>

              <div>
                <label
                  htmlFor="notes"
                  className="mb-2 block text-xs font-bold text-slate-600"
                >
                  Notes{" "}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>

                <textarea
                  id="notes"
                  name="notes"
                  value={form.notes}
                  onChange={updateField}
                  maxLength={255}
                  rows={3}
                  placeholder="Add any payment details..."
                  className="w-full resize-y rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-4 focus:ring-blue-100/60"
                />
              </div>

              <p className="rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3 text-xs leading-5 text-amber-700">
                Recording a payment only saves the payment history. It will not
                change the clinic subscription, plan or expiry date.
              </p>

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
                  disabled={saving || subscriptions.length === 0}
                  className="min-h-11 rounded-xl bg-blue-600 px-6 text-sm font-bold text-white shadow-[0_5px_18px_rgba(37,99,235,0.2)] transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {receipt && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-900/25 px-4 py-8 backdrop-blur-md">
          <section className="my-auto w-full max-w-[440px] rounded-[28px] border border-white/90 bg-white/95 p-7 text-center shadow-[0_30px_100px_rgba(20,50,100,0.22)] backdrop-blur-2xl animate-[fadeUp_350ms_ease_both]">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-2xl text-emerald-600">
              ✓
            </span>

            <h2 className="mt-4 text-xl font-bold text-[#172b4d]">
              Payment Recorded
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              The subscription payment has been saved successfully.
            </p>

            <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 text-left">
              <div className="flex justify-between gap-3 text-xs">
                <span className="text-slate-500">Payment Record</span>
                <span className="font-bold text-[#172b4d]">
                  #{receipt.paymentId}
                </span>
              </div>

              <div className="mt-3 flex justify-between gap-3 text-xs">
                <span className="text-slate-500">Clinic</span>
                <span className="text-right font-semibold text-[#172b4d]">
                  {receipt.clinicName}
                </span>
              </div>

              <div className="mt-3 flex justify-between gap-3 text-xs">
                <span className="text-slate-500">Plan</span>
                <span className="font-semibold text-[#172b4d]">
                  {receipt.planName}
                </span>
              </div>

              <div className="mt-3 flex justify-between gap-3 text-xs">
                <span className="text-slate-500">Amount</span>
                <span className="font-bold text-emerald-700">
                  {formatPrice(receipt.amount)}
                </span>
              </div>

              <div className="mt-3 flex justify-between gap-3 text-xs">
                <span className="text-slate-500">Method</span>
                <span className="font-semibold text-[#172b4d]">
                  {getMethodLabel(receipt.paymentMethod)}
                </span>
              </div>

              {receipt.transactionReference && (
                <div className="mt-3 flex justify-between gap-3 text-xs">
                  <span className="text-slate-500">Reference</span>
                  <span className="max-w-[60%] break-all text-right font-semibold text-[#172b4d]">
                    {receipt.transactionReference}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="mt-6 min-h-11 w-full rounded-xl bg-blue-600 px-5 text-sm font-bold text-white transition hover:bg-blue-700"
            >
              Close
            </button>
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
