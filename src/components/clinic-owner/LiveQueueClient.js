"use client";
import { announceQueueToken } from "@/lib/queue-announcement";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const EMPTY_SUMMARY = {
  total: 0,
  waiting: 0,
  completed: 0,
  noShow: 0,
};

const STATUS_FILTERS = [
  { label: "All", value: "all" },
  { label: "Waiting", value: "waiting" },
  { label: "Called", value: "called" },
  { label: "In Consultation", value: "in_service" },
  { label: "Completed", value: "completed" },
  { label: "No Show", value: "no_show" },
  { label: "Legacy skipped", value: "skipped" },
];

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50";

function formatTime(value) {
  if (!value) return "—";

  const parts = String(value).split(":");
  if (parts.length < 2) return value;

  const hours = Number(parts[0]);
  const minutes = parts[1];

  if (!Number.isFinite(hours)) return value;

  const suffix = hours >= 12 ? "PM" : "AM";
  return `${hours % 12 || 12}:${minutes} ${suffix}`;
}

function getStatusLabel(status) {
  const labels = {
    waiting: "Waiting",
    called: "Called",
    in_service: "In Consultation",
    completed: "Completed",
    no_show: "No Show",
    cancelled: "Cancelled",
  };

  return labels[status] || status;
}

function getStatusStyle(status) {
  const styles = {
    waiting: "border-amber-200 bg-amber-50 text-amber-700",
    called: "border-blue-200 bg-blue-50 text-blue-700",
    in_service: "border-purple-200 bg-purple-50 text-purple-700",
    completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
    no_show: "border-rose-200 bg-rose-50 text-rose-700",
    cancelled: "border-slate-200 bg-slate-100 text-slate-600",
  };

  return styles[status] || "border-slate-200 bg-slate-50 text-slate-600";
}

function getPriorityLabel(level) {
  if (Number(level) === 2) return "Urgent";
  if (Number(level) === 1) return "Priority";
  return "Normal";
}

function getPriorityStyle(level) {
  if (Number(level) === 2) {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }

  if (Number(level) === 1) {
    return "border-orange-200 bg-orange-50 text-orange-700";
  }

  return "border-slate-200 bg-slate-50 text-slate-600";
}

function getTokenNumber(token) {
  return token?.token_number ?? "—";
}

export default function LiveQueueClient() {
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [filter, setFilter] = useState("all");
  const [connectionStatus, setConnectionStatus] = useState("connecting");

  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState("ur");
  const [voiceAvailable, setVoiceAvailable] = useState(true);

  const eventSourceRef = useRef(null);
  const actionLoadingRef = useRef(false);
  const [streamError, setStreamError] = useState("");
  const cooldownRef = useRef(0);
  const [reconnectKey, setReconnectKey] = useState(0);

  const loadQueue = useCallback(async (showLoader = false) => {
    if (showLoader) setRefreshing(true);

    try {
      const response = await fetch("/api/clinic-owner/live-queue", {
        cache: "no-store",
        credentials: "same-origin",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load the live queue.");
      }

      setQueue(result.queue);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load the live queue.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

 useEffect(() => {
  const timer = window.setTimeout(() => {
    loadQueue();
  }, 0);

  return () => window.clearTimeout(timer);
}, [loadQueue]);

  // SSE live updates
  useEffect(() => {
    let active = true;
    let reconnectTimer = null;

    const now = Date.now();
    if (now < cooldownRef.current) {
      setConnectionStatus("connecting");
      setStreamError("Connection rate-limited. Retrying shortly...");
      reconnectTimer = window.setTimeout(() => {
        if (active) setReconnectKey((key) => key + 1);
      }, cooldownRef.current - now);
      return () => {
        active = false;
        if (reconnectTimer) window.clearTimeout(reconnectTimer);
      };
    }

    const source = new EventSource("/api/clinic-owner/live-queue/stream");

    eventSourceRef.current = source;

    source.onopen = () => {
      if (active) {
        setConnectionStatus("connected");
        setStreamError("");
      }
    };

    source.addEventListener("queue", (event) => {
      if (!active) return;

      try {
        setQueue(JSON.parse(event.data));
        setError("");
      } catch {
        setError("Received an invalid live queue update.");
      }
    });

    source.addEventListener("stream-error", () => {
      if (active) setConnectionStatus("reconnecting");
    });

    source.onerror = () => {
      if (!active) return;
      source.close();
      setConnectionStatus("reconnecting");
      setStreamError("Live queue connection interrupted. Reconnecting...");
      cooldownRef.current = Date.now() + 10000;
      reconnectTimer = window.setTimeout(() => {
        if (active) setReconnectKey((key) => key + 1);
      }, 10000);
    };

    return () => {
      active = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      source.close();
      eventSourceRef.current = null;
    };
  }, [reconnectKey]);

  // Check browser speech support
 useEffect(() => {
  if (!("speechSynthesis" in window)) {
    const timer = window.setTimeout(() => {
      setVoiceAvailable(false);
    }, 0);

    return () => window.clearTimeout(timer);
  }

  return () => {
    window.speechSynthesis.cancel();
  };
}, []);

  const speakToken = useCallback(
    (token) => {
      if (!voiceEnabled || !token) return;

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceAvailable(false);
        return;
      }

      const patientName = token.patient_name || "Patient";
      const tokenNumber = token.token_number;

      const announcement =
        voiceLanguage === "ur"
          ? `توکن نمبر ${tokenNumber}۔  براہ کرم ڈاکٹر کے پاس تشریف لائیں۔`
          : `Token number ${tokenNumber} please proceed to the doctor.`;

      const voices = window.speechSynthesis.getVoices();

      const preferredVoice = voices.find((voice) =>
        voice.lang
          .toLowerCase()
          .startsWith(voiceLanguage === "ur" ? "ur" : "en"),
      );

      const utterance = new SpeechSynthesisUtterance(announcement);

      utterance.lang = voiceLanguage === "ur" ? "ur-PK" : "en-US";
      utterance.rate = 0.9;
      utterance.pitch = 1;

      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    },
    [voiceEnabled, voiceLanguage],
  );

  async function performAction(payload) {
    if (actionLoadingRef.current) return null;

    actionLoadingRef.current = true;
    setActionLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/clinic-owner/live-queue", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to perform this action.");
      }

      setSuccess(result.message || "Action completed successfully.");

      await loadQueue();

      return result;
    } catch (err) {
      setError(err.message || "Something went wrong.");
      return null;
    } finally {
      actionLoadingRef.current = false;
      setActionLoading(false);
    }
  }

 async function handleCallNext() {
   const result = await performAction({
     action: "call_next",
   });

   if (result?.success && result.result && voiceEnabled) {
     await announceQueueToken({
       token_number: result.result.tokenNumber,
       patient_name: result.result.patientName,
       language: voiceLanguage,
     });
   }
 }

  // Recall now also announces the patient again.
 async function handleRecall(token) {
   const result = await performAction({
     action: "recall",
     tokenId: String(token.id),
   });

   if (result?.success && voiceEnabled) {
     await announceQueueToken({
       token_number: token.token_number,
       patient_name: token.patient_name,
       language: voiceLanguage,
     });
   }
 }
  async function handlePauseToggle() {
    if (!queue) return;

    await performAction({
      action: "pause",
      paused: !queue.settings.isPaused,
    });
  }

  async function handlePriority(token, priorityLevel) {
    await performAction({
      action: "priority",
      tokenId: String(token.id),
      priorityLevel,
    });
  }

  async function handleTokenAction(action, token) {
    await performAction({
      action,
      tokenId: String(token.id),
    });
  }

  const tokens = queue?.tokens ?? EMPTY_TOKENS;
  const summary = queue?.summary || EMPTY_SUMMARY;
  const EMPTY_TOKENS = [];
  const settings = queue?.settings;

  const filteredTokens = useMemo(() => {
    if (filter === "all") return tokens;

    return tokens.filter((token) => token.status === filter);
  }, [tokens, filter]);

  const activeToken = tokens.find(
    (token) => token.status === "in_service" || token.status === "called",
  );

  const connectionLabel = {
    connected: "Live updates connected",
    connecting: "Connecting to live updates",
    reconnecting: "Reconnecting...",
  };

  const connectionColor = {
    connected: "bg-emerald-500",
    connecting: "bg-amber-500",
    reconnecting: "bg-orange-500",
  };

  const clinicOpen = settings?.isOpen;
  const queuePaused = settings?.isPaused;

  return (
    <main className="space-y-6 pb-8">
      {/* Page heading */}
      <section className="flex flex-col justify-between gap-5 animate-[fadeUp_700ms_ease_both] lg:flex-row lg:items-center">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            QUEUE CONTROL CENTER
          </span>

          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            Live Queue
          </h1>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            Monitor patient flow and manage today&apos;s clinic queue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadQueue(true)}
            disabled={refreshing || loading}
            className={`${BUTTON_BASE} border border-blue-100 bg-white/80 text-slate-700 shadow-sm hover:bg-white`}
          >
            <span className={refreshing ? "animate-spin" : ""}>↻</span>
            Refresh
          </button>

          <button
            type="button"
            onClick={handlePauseToggle}
            disabled={actionLoading || loading || !settings || !clinicOpen}
            className={`${BUTTON_BASE} ${
              queuePaused
                ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                : "border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
            }`}
          >
            {queuePaused ? "▶ Resume Queue" : "Ⅱ Pause Queue"}
          </button>
        </div>
      </section>

      {/* Connection status */}
      <section className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 rounded-full border border-white/80 bg-white/60 px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur-xl">
          <span
            className={`h-2 w-2 rounded-full ${connectionColor[connectionStatus]}`}
          />
          {connectionLabel[connectionStatus]}
        </div>

        {settings && (
          <>
            <span
              className={`rounded-full border px-3.5 py-2 text-xs font-semibold ${
                clinicOpen
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {clinicOpen ? "Clinic Open" : "Clinic Closed"}
            </span>

            {queuePaused && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-700">
                Queue Paused
              </span>
            )}
          </>
        )}

        {queue?.date && (
          <span className="text-xs font-medium text-slate-400">
            Queue date: {queue.date}
          </span>
        )}
      </section>

      {/* Messages */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      {streamError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-700"
        >
          {streamError}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-700"
        >
          {success}
        </div>
      )}

      {/* Statistics */}
      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          {
            label: "Total Tokens",
            value: summary.total,
            icon: "▤",
            tone: "text-blue-600 bg-blue-50 border-blue-100",
          },
          {
            label: "Waiting",
            value: summary.waiting,
            icon: "◷",
            tone: "text-amber-600 bg-amber-50 border-amber-100",
          },
          {
            label: "Completed",
            value: summary.completed,
            icon: "✓",
            tone: "text-emerald-600 bg-emerald-50 border-emerald-100",
          },
          {
            label: "No Show",
            value: summary.noShow,
            icon: "↷",
            tone: "text-rose-600 bg-rose-50 border-rose-100",
          },
        ].map((stat, index) => (
          <article
            key={stat.label}
            style={{ animationDelay: `${index * 100}ms` }}
            className="relative overflow-hidden rounded-[24px] border border-white/80 bg-white/60 p-5 shadow-[0_12px_35px_rgba(35,75,140,0.07)] backdrop-blur-2xl animate-[fadeUp_750ms_ease_both] sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 sm:text-sm">
                {stat.label}
              </span>
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl border text-lg ${stat.tone}`}
              >
                {stat.icon}
              </span>
            </div>

            <div className="mt-5 text-3xl font-bold tracking-tight text-[#142344] sm:text-[38px]">
              {loading ? "—" : stat.value}
            </div>
          </article>
        ))}
      </section>

      {/* Main controls */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_0.75fr]">
        {/* Current patient */}
        <article className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/60 p-6 shadow-[0_15px_45px_rgba(35,75,140,0.08)] backdrop-blur-2xl sm:p-8">
          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-blue-400/10 blur-3xl" />

          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold tracking-[0.2em] text-blue-500">
                  CURRENT PATIENT
                </span>
                <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
                  Now Serving
                </h2>
              </div>

              <span className="rounded-full border border-blue-100 bg-blue-50/80 px-3 py-1.5 text-xs font-semibold text-blue-600">
                Live Queue
              </span>
            </div>

            {activeToken ? (
              <div className="mt-7 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    Token Number
                  </p>
                  <div className="mt-1 text-6xl font-bold tracking-tight text-blue-600">
                    {getTokenNumber(activeToken)}
                  </div>

                  <h3 className="mt-4 text-xl font-bold text-[#172b4d]">
                    {activeToken.patient_name}
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    {activeToken.patient_phone || "No phone number"}
                  </p>

                  <p className="mt-2 text-xs font-medium text-slate-400">
                    {activeToken.service_name_snapshot ||
                      "General Consultation"}
                  </p>
                </div>

                <div className="flex flex-col items-start gap-3 sm:items-end">
                  <span
                    className={`rounded-full border px-3 py-2 text-xs font-semibold ${getStatusStyle(activeToken.status)}`}
                  >
                    {getStatusLabel(activeToken.status)}
                  </span>

                  {activeToken.status === "called" && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleRecall(activeToken)}
                        className={`${BUTTON_BASE} border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100`}
                      >
                        ↻ Recall
                      </button>

                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleTokenAction("no_show", activeToken)}
                        className={`${BUTTON_BASE} border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100`}
                      >
                        No Show
                      </button>

                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleTokenAction("start", activeToken)}
                        className={`${BUTTON_BASE} bg-blue-600 text-white shadow-md shadow-blue-500/20 hover:bg-blue-700`}
                      >
                        Start Consultation
                      </button>
                    </div>
                  )}

                  {activeToken.status === "in_service" && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() =>
                          handleTokenAction("complete", activeToken)
                        }
                        className={`${BUTTON_BASE} bg-emerald-600 text-white shadow-md shadow-emerald-500/20 hover:bg-emerald-700`}
                      >
                        ✓ Complete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-7 rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 px-5 py-9 text-center">
                <div className="text-4xl text-blue-300">◷</div>
                <h3 className="mt-3 font-bold text-[#203657]">
                  No Active Patient
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Call the next patient to start serving.
                </p>
              </div>
            )}

            <div className="mt-7 border-t border-blue-100/70 pt-6">
              <button
                type="button"
                onClick={handleCallNext}
                disabled={
                  actionLoading ||
                  loading ||
                  !clinicOpen ||
                  queuePaused ||
                  Boolean(activeToken) ||
                  summary.waiting === 0
                }
                className={`${BUTTON_BASE} w-full rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 py-4 text-base text-white shadow-[0_10px_25px_rgba(37,99,235,0.22)] hover:-translate-y-0.5 hover:from-blue-700 hover:to-blue-800`}
              >
                {actionLoading ? "Processing..." : "→ Call Next Patient"}
              </button>

              {activeToken && (
                <p className="mt-3 text-center text-xs text-slate-400">
                  Complete the active consultation before calling the next
                  one.
                </p>
              )}

              {!activeToken && summary.waiting === 0 && (
                <p className="mt-3 text-center text-xs text-slate-400">
                  There are no waiting patients right now.
                </p>
              )}
            </div>
          </div>
        </article>

        {/* Voice settings */}
        <article className="rounded-[28px] border border-white/80 bg-white/60 p-6 shadow-[0_12px_40px_rgba(35,75,140,0.07)] backdrop-blur-2xl sm:p-7">
          <span className="text-[10px] font-bold tracking-[0.2em] text-blue-500">
            VOICE ANNOUNCEMENTS
          </span>

          <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
            Patient Calling Voice
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            Announce the token number and patient name when you call or recall a
            patient.
          </p>

          <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#203657]">Enable Voice</p>
              <p className="mt-1 text-xs text-slate-500">
                Automatic patient announcement
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-label="Enable voice announcements"
              aria-checked={voiceEnabled}
              onClick={() => setVoiceEnabled((value) => !value)}
              className={`relative flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-2 ${
                voiceEnabled ? "bg-blue-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200 ease-in-out ${
                  voiceEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="mt-5">
            <label
              htmlFor="voice-language"
              className="mb-2 block text-sm font-semibold text-slate-600"
            >
              Announcement Language
            </label>

            <select
              id="voice-language"
              value={voiceLanguage}
              onChange={(event) => setVoiceLanguage(event.target.value)}
              className="w-full rounded-xl border border-blue-100 bg-white px-4 py-3 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="ur">Urdu</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-500">
              Announcement Settings
            </p>

            <p className="mt-2 text-sm font-semibold text-[#203657]">
              Female Voice · Fixed Notification Tune
            </p>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              The same voice and notification tune will be used for every
              patient announcement.
            </p>
          </div>

          {!voiceAvailable && (
            <p className="mt-4 text-xs leading-5 text-amber-700">
              Speech synthesis is not supported in this browser.
            </p>
          )}

          <p className="mt-4 text-xs leading-5 text-slate-400">
            Voice availability depends on your browser and installed system
            voices. Urdu voice may not be available on every device.
          </p>
        </article>
      </section>

      {/* Today's queue */}
      <section className="overflow-hidden rounded-[28px] border border-white/80 bg-white/60 shadow-[0_12px_40px_rgba(35,75,140,0.07)] backdrop-blur-2xl">
        <div className="flex flex-col justify-between gap-4 border-b border-blue-100/70 p-5 sm:p-7 lg:flex-row lg:items-center">
          <div>
            <span className="text-[10px] font-bold tracking-[0.2em] text-blue-500">
              PATIENT MANAGEMENT
            </span>
            <h2 className="mt-2 text-xl font-bold text-[#172b4d]">
              Today&apos;s Queue
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              View and manage all tokens for today.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setFilter(item.value)}
                className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  filter === item.value
                    ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                    : "border border-blue-100 bg-white/80 text-slate-600 hover:bg-blue-50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm font-medium text-slate-400">
            Loading today&apos;s queue...
          </div>
        ) : filteredTokens.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <div className="text-4xl text-blue-200">▤</div>
            <h3 className="mt-3 font-bold text-[#203657]">No Tokens Found</h3>
            <p className="mt-1 text-sm text-slate-400">
              No tokens match the selected filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead>
                <tr className="border-b border-blue-100/70 bg-blue-50/40 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-4 font-bold">Token</th>
                  <th className="px-6 py-4 font-bold">Patient</th>
                  <th className="px-6 py-4 font-bold">Service</th>
                  <th className="px-6 py-4 font-bold">Time</th>
                  <th className="px-6 py-4 font-bold">Priority</th>
                  <th className="px-6 py-4 font-bold">Status</th>
                  <th className="px-6 py-4 text-right font-bold">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-blue-50">
                {filteredTokens.map((token) => (
                  <tr
                    key={token.id}
                    className="transition-colors hover:bg-white/70"
                  >
                    <td className="px-6 py-4">
                      <span className="font-bold text-blue-600">
                        #{getTokenNumber(token)}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-sm font-bold text-[#203657]">
                        {token.patient_name}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {token.patient_phone || "No phone"}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-600">
                      {token.service_name_snapshot || "General Consultation"}
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-600">
                      {formatTime(token.consultation_time)}
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getPriorityStyle(token.priority_level)}`}
                      >
                        {getPriorityLabel(token.priority_level)}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getStatusStyle(token.status)}`}
                      >
                        {getStatusLabel(token.status)}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-2">
                        {["waiting", "called"].includes(token.status) && (
                          <select
                            aria-label={`Priority for token ${token.token_number}`}
                            value={Number(token.priority_level)}
                            disabled={actionLoading}
                            onChange={(event) =>
                              handlePriority(token, Number(event.target.value))
                            }
                            className="max-w-[115px] rounded-lg border border-blue-100 bg-white px-2 py-2 text-xs font-semibold text-slate-600 outline-none focus:border-blue-500"
                          >
                            <option value={0}>Normal</option>
                            <option value={1}>Priority</option>
                            <option value={2}>Urgent</option>
                          </select>
                        )}

                        {token.status === "called" && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleRecall(token)}
                              className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                            >
                              Recall
                            </button>

                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleTokenAction("no_show", token)}
                              className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              No Show
                            </button>

                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleTokenAction("start", token)}
                              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              Start
                            </button>
                          </>
                        )}

                        {token.status === "in_service" && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() =>
                                handleTokenAction("complete", token)
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Complete
                            </button>
                          </>
                        )}

                        {!["waiting", "called", "in_service"].includes(
                          token.status,
                        ) && <span className="text-xs text-slate-400">—</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-100/70 px-6 py-4">
          <p className="text-xs text-slate-400">
            Showing {filteredTokens.length} of {tokens.length} tokens
          </p>
          <p className="text-xs font-medium text-blue-500">
            Updates automatically
          </p>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400">
        <span className="font-bold text-blue-500/70">QUEUELY</span>
        <span>SMART CLINIC QUEUE MANAGEMENT</span>
      </footer>
    </main>
  );
}
