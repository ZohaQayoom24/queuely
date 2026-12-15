"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";

export default function TrackTokenPage() {
  const params = useParams();
  const clinicSlug = params.clinicSlug;

  const [token, setToken] = useState("");
  const [last4, setLast4] = useState("");
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [popupOpen, setPopupOpen] = useState(false);
  const [live, setLive] = useState(false);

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

    setError("");
    setTracking(null);
    setPopupOpen(false);
    closeStream();

    if (!token.trim() || !/^\d{4}$/.test(last4)) {
      setError("Enter your token number and the last 4 digits of your phone.");
      return;
    }

    setLoading(true);

    try {
      const query = new URLSearchParams({
        clinic: clinicSlug,
        token: token.trim(),
        last4,
      });

      const response = await fetch(`/api/public/track?${query}`, {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to find your token.");
      }

      setTracking(result.tracking);
      setPopupOpen(true);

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
        setLive(false);
      };
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function closePopup() {
    setPopupOpen(false);
    closeStream();
  }

  const patient = tracking?.patientToken;
  const current = tracking?.currentToken;

  const statusLabels = {
    waiting: "Waiting in queue",
    called: "Your token has been called",
    in_service: "Consultation in progress",
    completed: "Consultation completed",
    skipped: "Token skipped",
    cancelled: "Token cancelled",
  };

  return (
    <main className="tracking-page">
      <div className="tracking-glow tracking-glow-one" />
      <div className="tracking-glow tracking-glow-two" />

      <section className="tracking-shell">
        <div className="tracking-brand">
          <span className="tracking-brand-icon">Q</span>
          <span>Queuely</span>
        </div>

        <div className="tracking-intro">
          <span className="tracking-eyebrow">SMART CLINIC QUEUE</span>

          <h1>
            Your time matters.
            <br />
            <span>Track your token.</span>
          </h1>

          <p>
            Stay updated with your queue position and estimated waiting time.
            No need to keep checking at the reception.
          </p>
        </div>

        <form className="tracking-form" onSubmit={handleTrack}>
          <label htmlFor="token-number">Enter Your Token Number</label>

          <div className="tracking-input-wrap">
            <span className="tracking-input-icon">#</span>
            <input
              id="token-number"
              type="number"
              min="1"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="e.g. 24"
              required
            />
          </div>

          <label htmlFor="phone-last4">Last 4 digits of registered phone</label>

          <div className="tracking-input-wrap">
            <span className="tracking-input-icon">+92</span>
            <input
              id="phone-last4"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(event) =>
                setLast4(event.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="e.g. 1234"
              required
            />
          </div>

          {error && <p className="tracking-error">{error}</p>}

          <button className="tracking-submit" type="submit" disabled={loading}>
            {loading ? (
              <>
                <span className="tracking-spinner" />
                Checking queue...
              </>
            ) : (
              <>
                Track My Token <span>→</span>
              </>
            )}
          </button>

          <div className="tracking-form-note">
            <span className="tracking-secure-dot" />
            Your details are verified securely.
          </div>
        </form>

        <div className="tracking-footer">
          <span>Powered by Queuely</span>
          <span>Skip the queue, not the doctor.</span>
        </div>
      </section>

      {popupOpen && tracking && (
        <div className="tracking-overlay" onMouseDown={closePopup}>
          <section
            className="tracking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tracking-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="tracking-close"
              type="button"
              onClick={closePopup}
              aria-label="Close tracking"
            >
              ×
            </button>

            <div className="tracking-modal-heading">
              <span className="tracking-eyebrow">LIVE TOKEN STATUS</span>
              <h2 id="tracking-modal-title">Your Queue Update</h2>
              <span className={`tracking-live ${live ? "is-live" : ""}`}>
                <span />
                {live ? "LIVE UPDATES" : "CONNECTING"}
              </span>
            </div>

            <div className="tracking-token-highlight">
              <span>YOUR TOKEN</span>
              <strong>#{patient.tokenNumber}</strong>
              <p>{statusLabels[patient.status] || patient.status}</p>
            </div>

            <div className="tracking-stats">
              <div className="tracking-stat">
                <span>Patients ahead</span>
                <strong>
                  {patient.status === "waiting"
                    ? patient.patientsAhead
                    : "—"}
                </strong>
              </div>

              <div className="tracking-stat">
                <span>Estimated wait</span>
                <strong>
                  {patient.status === "waiting"
                    ? `${patient.estimatedWaitMinutes} min`
                    : patient.status === "completed"
                      ? "Done"
                      : "Now"}
                </strong>
              </div>
            </div>

            <div className="tracking-current">
              <div className="tracking-section-heading">
                <span className="tracking-section-dot current-dot" />
                <h3>Present Token</h3>
              </div>

              <div className="tracking-current-card">
                {current ? (
                  <>
                    <span>NOW SERVING</span>
                    <strong>#{current.tokenNumber}</strong>
                    <small>
                      {current.status === "in_service"
                        ? "Consultation in progress"
                        : "Token called"}
                    </small>
                  </>
                ) : (
                  <p>No token is currently being served.</p>
                )}
              </div>
            </div>

            <div className="tracking-queue-columns">
              <div>
                <div className="tracking-section-heading">
                  <span className="tracking-section-dot past-dot" />
                  <h3>Past Tokens</h3>
                </div>

                <div className="tracking-mini-list">
                  {tracking.pastTokens.length ? (
                    tracking.pastTokens.map((item) => (
                      <div key={item.tokenNumber} className="tracking-mini-item">
                        <span>#{item.tokenNumber}</span>
                        <small>Completed</small>
                      </div>
                    ))
                  ) : (
                    <p className="tracking-empty">No completed tokens yet.</p>
                  )}
                </div>
              </div>

              <div>
                <div className="tracking-section-heading">
                  <span className="tracking-section-dot next-dot" />
                  <h3>Upcoming</h3>
                </div>

                <div className="tracking-mini-list">
                  {tracking.upcomingTokens.length ? (
                    tracking.upcomingTokens.map((item) => (
                      <div key={item.tokenNumber} className="tracking-mini-item">
                        <span>#{item.tokenNumber}</span>
                        <small>Waiting</small>
                      </div>
                    ))
                  ) : (
                    <p className="tracking-empty">No upcoming tokens.</p>
                  )}
                </div>
              </div>
            </div>

            {tracking.queue.isPaused && (
              <p className="tracking-notice">
                The clinic queue is temporarily paused. Your estimated wait
                may change.
              </p>
            )}

            {!tracking.queue.isOpen && (
              <p className="tracking-notice">
                The clinic is currently closed.
              </p>
            )}

            <div className="tracking-modal-footer">
              <span>
                Average consultation: {tracking.queue.averageTime} min
              </span>
              <span>
                {tracking.queue.waitingCount} patients waiting
              </span>
            </div>
          </section>
        </div>
      )}

      <style jsx global>{`
        .tracking-page {
          min-height: 100vh;
          position: relative;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 48px 20px;
          color: #f8fafc;
          background:
            radial-gradient(circle at 15% 15%, #172554 0, transparent 35%),
            radial-gradient(circle at 85% 85%, #172554 0, transparent 35%),
            #080f20;
          font-family: Arial, Helvetica, sans-serif;
        }

        .tracking-glow {
          position: absolute;
          width: 360px;
          height: 360px;
          border-radius: 50%;
          filter: blur(100px);
          opacity: 0.24;
          pointer-events: none;
          background: #2563eb;
        }

        .tracking-glow-one {
          top: -180px;
          left: -100px;
        }

        .tracking-glow-two {
          bottom: -200px;
          right: -100px;
        }

        .tracking-shell {
          position: relative;
          z-index: 1;
          width: min(100%, 530px);
          padding: 38px;
          border: 1px solid rgba(148, 163, 184, 0.2);
          border-radius: 28px;
          background: rgba(15, 23, 42, 0.66);
          backdrop-filter: blur(24px);
          box-shadow: 0 25px 90px rgba(0, 0, 0, 0.36);
        }

        .tracking-brand {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 20px;
          font-weight: 750;
          letter-spacing: -0.5px;
        }

        .tracking-brand-icon {
          width: 35px;
          height: 35px;
          display: grid;
          place-items: center;
          border-radius: 11px;
          background: #2563eb;
          box-shadow: 0 0 25px rgba(37, 99, 235, 0.5);
        }

        .tracking-intro {
          margin-top: 45px;
        }

        .tracking-eyebrow {
          color: #60a5fa;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .tracking-intro h1 {
          margin: 13px 0;
          font-size: clamp(34px, 7vw, 47px);
          line-height: 1.13;
          letter-spacing: -1.8px;
        }

        .tracking-intro h1 span {
          color: #60a5fa;
        }

        .tracking-intro p {
          max-width: 420px;
          color: #94a3b8;
          font-size: 14px;
          line-height: 1.8;
        }

        .tracking-form {
          display: grid;
          gap: 11px;
          margin-top: 32px;
        }

        .tracking-form label {
          margin-top: 7px;
          color: #cbd5e1;
          font-size: 12px;
          font-weight: 650;
        }

        .tracking-input-wrap {
          height: 54px;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 0 16px;
          border: 1px solid rgba(148, 163, 184, 0.2);
          border-radius: 13px;
          background: rgba(2, 6, 23, 0.42);
          transition: border-color 180ms ease, box-shadow 180ms ease;
        }

        .tracking-input-wrap:focus-within {
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.13);
        }

        .tracking-input-icon {
          color: #60a5fa;
          font-size: 15px;
          font-weight: 800;
        }

        .tracking-input-wrap input {
          width: 100%;
          border: 0;
          outline: 0;
          color: white;
          background: transparent;
          font-size: 14px;
        }

        .tracking-input-wrap input::placeholder {
          color: #64748b;
        }

        .tracking-submit {
          min-height: 54px;
          margin-top: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          border: 0;
          border-radius: 13px;
          color: white;
          background: linear-gradient(110deg, #2563eb, #3b82f6);
          box-shadow: 0 9px 28px rgba(37, 99, 235, 0.27);
          font-size: 14px;
          font-weight: 750;
          cursor: pointer;
          transition: transform 180ms ease, box-shadow 180ms ease;
        }

        .tracking-submit:hover {
          transform: translateY(-2px);
          box-shadow: 0 13px 34px rgba(37, 99, 235, 0.38);
        }

        .tracking-submit:disabled {
          opacity: 0.7;
          cursor: wait;
          transform: none;
        }

        .tracking-spinner {
          width: 16px;
          height: 16px;
          border: 2px solid rgba(255,255,255,0.35);
          border-top-color: white;
          border-radius: 50%;
          animation: tracking-spin 700ms linear infinite;
        }

        .tracking-form-note {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 5px;
          color: #64748b;
          font-size: 11px;
        }

        .tracking-secure-dot,
        .tracking-live span {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #34d399;
        }

        .tracking-footer {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin-top: 38px;
          padding-top: 18px;
          border-top: 1px solid rgba(148, 163, 184, 0.12);
          color: #64748b;
          font-size: 10px;
        }

        .tracking-error {
          margin: 4px 0;
          color: #fca5a5;
          font-size: 12px;
          line-height: 1.5;
        }

        .tracking-overlay {
          position: fixed;
          z-index: 1000;
          inset: 0;
          display: grid;
          place-items: center;
          padding: 20px;
          overflow-y: auto;
          background: rgba(2, 6, 23, 0.75);
          backdrop-filter: blur(12px);
          animation: tracking-fade-in 220ms ease both;
        }

        .tracking-modal {
          position: relative;
          width: min(100%, 610px);
          max-height: calc(100vh - 40px);
          overflow-y: auto;
          padding: 30px;
          border: 1px solid rgba(147, 197, 253, 0.25);
          border-radius: 25px;
          background:
            radial-gradient(circle at 90% 0%, rgba(37, 99, 235, 0.17), transparent 35%),
            rgba(15, 23, 42, 0.96);
          box-shadow: 0 30px 100px rgba(0, 0, 0, 0.55);
          animation: tracking-popup-in 420ms cubic-bezier(.2,.8,.2,1) both;
        }

        .tracking-close {
          position: absolute;
          top: 17px;
          right: 18px;
          width: 34px;
          height: 34px;
          border: 1px solid rgba(148, 163, 184, 0.2);
          border-radius: 50%;
          color: #cbd5e1;
          background: rgba(30, 41, 59, 0.7);
          font-size: 23px;
          cursor: pointer;
        }

        .tracking-modal-heading h2 {
          margin: 8px 0 12px;
          font-size: 25px;
          letter-spacing: -0.6px;
        }

        .tracking-live {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          color: #94a3b8;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1.3px;
        }

        .tracking-live.is-live span {
          box-shadow: 0 0 12px #34d399;
          animation: tracking-pulse 1.5s infinite;
        }

        .tracking-token-highlight {
          margin-top: 23px;
          padding: 22px;
          text-align: center;
          border: 1px solid rgba(96, 165, 250, 0.2);
          border-radius: 18px;
          background: linear-gradient(130deg, rgba(37, 99, 235, 0.18), rgba(30, 41, 59, 0.45));
        }

        .tracking-token-highlight > span,
        .tracking-current-card > span {
          color: #93c5fd;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1.8px;
        }

        .tracking-token-highlight strong {
          display: block;
          margin: 5px 0;
          color: white;
          font-size: 48px;
          letter-spacing: -2px;
        }

        .tracking-token-highlight p {
          margin: 0;
          color: #bfdbfe;
          font-size: 12px;
        }

        .tracking-stats {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-top: 13px;
        }

        .tracking-stat {
          padding: 17px;
          border: 1px solid rgba(148, 163, 184, 0.13);
          border-radius: 14px;
          background: rgba(30, 41, 59, 0.5);
        }

        .tracking-stat span {
          display: block;
          color: #94a3b8;
          font-size: 10px;
        }

        .tracking-stat strong {
          display: block;
          margin-top: 7px;
          color: white;
          font-size: 23px;
        }

        .tracking-current {
          margin-top: 24px;
        }

        .tracking-section-heading {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
        }

        .tracking-section-heading h3 {
          margin: 0;
          color: #e2e8f0;
          font-size: 12px;
          font-weight: 750;
        }

        .tracking-section-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
        }

        .current-dot { background: #60a5fa; }
        .past-dot { background: #34d399; }
        .next-dot { background: #fbbf24; }

        .tracking-current-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 17px;
          border: 1px solid rgba(96, 165, 250, 0.18);
          border-radius: 14px;
          background: rgba(30, 64, 175, 0.12);
        }

        .tracking-current-card strong {
          margin: 4px 0;
          color: #93c5fd;
          font-size: 29px;
        }

        .tracking-current-card small,
        .tracking-current-card p {
          margin: 0;
          color: #94a3b8;
          font-size: 11px;
        }

        .tracking-queue-columns {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 18px;
          margin-top: 23px;
        }

        .tracking-mini-list {
          display: grid;
          gap: 7px;
        }

        .tracking-mini-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 10px;
          border: 1px solid rgba(148, 163, 184, 0.1);
          border-radius: 10px;
          background: rgba(30, 41, 59, 0.42);
        }

        .tracking-mini-item span {
          color: #e2e8f0;
          font-size: 12px;
          font-weight: 750;
        }

        .tracking-mini-item small {
          color: #94a3b8;
          font-size: 9px;
        }

        .tracking-empty {
          color: #64748b;
          font-size: 10px;
          line-height: 1.6;
        }

        .tracking-notice {
          margin: 18px 0 0;
          padding: 12px;
          border: 1px solid rgba(251, 191, 36, 0.2);
          border-radius: 10px;
          color: #fcd34d;
          background: rgba(120, 53, 15, 0.15);
          font-size: 11px;
          line-height: 1.6;
        }

        .tracking-modal-footer {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          margin-top: 22px;
          padding-top: 15px;
          border-top: 1px solid rgba(148, 163, 184, 0.12);
          color: #64748b;
          font-size: 10px;
        }

        @keyframes tracking-spin {
          to { transform: rotate(360deg); }
        }

        @keyframes tracking-fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes tracking-popup-in {
          from {
            opacity: 0;
            transform: translateY(24px) scale(.96);
            filter: blur(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0);
          }
        }

        @keyframes tracking-pulse {
          50% { opacity: .35; }
        }

        @media (max-width: 520px) {
          .tracking-shell {
            padding: 25px 20px;
          }

          .tracking-intro {
            margin-top: 35px;
          }

          .tracking-footer {
            flex-direction: column;
          }

          .tracking-modal {
            padding: 23px 17px;
          }

          .tracking-queue-columns {
            gap: 10px;
          }

          .tracking-mini-item {
            padding: 9px 7px;
          }

          .tracking-modal-footer {
            flex-direction: column;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .tracking-page *,
          .tracking-page *::before,
          .tracking-page *::after {
            animation-duration: .01ms !important;
            animation-iteration-count: 1 !important;
            scroll-behavior: auto !important;
          }
        }
      `}</style>
    </main>
  );
}