"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

const subscribeToClient = () => () => {};

const INVALID_SETUP_LINK =
  "Setup link is invalid. Please use the latest invitation email.";

export default function SetupPasswordForm({ platformName = "Queuely" }) {
  const router = useRouter();
  const timersRef = useRef([]);

 const [token, setToken] = useState(() => {
  if (typeof window === "undefined") return "";

  const hashParams = new URLSearchParams(window.location.hash.slice(1));
  const receivedToken = hashParams.get("token") || "";

  return /^[a-f0-9]{64}$/i.test(receivedToken)
    ? receivedToken
    : "";
});

  const mounted = useSyncExternalStore(
    subscribeToClient,
    () => true,
    () => false,
  );

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [transitionPhase, setTransitionPhase] = useState("closing");

  const tokenIsValid = /^[a-f0-9]{64}$/i.test(token);
  const notice =
    message || (mounted && !tokenIsValid ? INVALID_SETUP_LINK : "");

  useEffect(() => {
    window.history.replaceState(null, "", "/setup-password");
  }, []);

  useEffect(() => {
    const openTimer = setTimeout(() => {
      setTransitionPhase("opening");

      const finishTimer = setTimeout(() => {
        setTransitionPhase("idle");
      }, 700);

      timersRef.current.push(finishTimer);
    }, 650);

    timersRef.current.push(openTimer);

    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, []);

  function playSuccessTransition() {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];

    setTransitionPhase("closing");

    const closeTimer = setTimeout(() => {
      setSuccess(true);
      setTransitionPhase("opening");

      const openTimer = setTimeout(() => {
        setTransitionPhase("idle");
        timersRef.current = [];
      }, 700);

      timersRef.current.push(openTimer);
    }, 650);

    timersRef.current.push(closeTimer);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
      setMessage(
        "Setup link is invalid. Please use the latest invitation email.",
      );
      return;
    }

    if (password.length < 12) {
      setMessage("Password must be at least 12 characters.");
      return;
    }

    if (new TextEncoder().encode(password).length > 1024) {
      setMessage("Password is too long.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/setup-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ token, password }),
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setMessage(
          result.message || "Unable to set up password. Please try again.",
        );
        return;
      }

      setMessage("Your account is now activated. You can log in.");

      setToken("");
      setPassword("");
      setConfirmPassword("");

      playSuccessTransition();
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-background-glow" />

      <div className="auth-brand">
        <Image
          src="/brand/Queuely-logo.png"
          alt={platformName}
          width={190}
          height={65}
          priority
          className="auth-brand-logo"
        />
      </div>

      <div className="auth-transition">
        <div className="auth-transition-content">
          <section className="auth-content">
            {!mounted ? (
              <div className="auth-heading">
                <h1>Verifying Invitation</h1>
                <p>Please wait while we verify your setup link.</p>
              </div>
            ) : success ? (
              <div className="auth-heading">
                <span className="auth-eyebrow">ACCOUNT ACTIVATED</span>
                <h1>You&apos;re All Set!</h1>
                <p>
                  Your {platformName} account has been activated successfully.
                </p>

                <div className="auth-invitation-panel">
                  <h2>Welcome to {platformName}</h2>
                  <p>
                    Your password is ready. You can now sign in to your account.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => router.push("/login")}
                  className="auth-submit"
                >
                  Go to Login
                </button>
              </div>
            ) : (
              <>
                <div className="auth-heading">
                  <span className="auth-eyebrow">ACCOUNT ACTIVATION</span>
                  <h1>Set Your Password</h1>
                  <p>
                    Create a secure password to activate your {platformName}{" "}
                    account.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="auth-form">
                  <div className="auth-field">
                    <label htmlFor="password">New Password</label>
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      minLength={12}
                      maxLength={1024}
                      autoComplete="new-password"
                      required
                      placeholder="Enter your new password"
                    />
                  </div>

                  <div className="auth-field">
                    <label htmlFor="confirmPassword">Confirm Password</label>
                    <input
                      id="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      minLength={12}
                      maxLength={1024}
                      autoComplete="new-password"
                      required
                      placeholder="Confirm your new password"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      checked={showPassword}
                      onChange={(event) =>
                        setShowPassword(event.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Show password
                  </label>

                  {notice && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className={`rounded-xl p-3 text-sm ${
                        success
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {notice}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !tokenIsValid}
                    className="auth-submit"
                  >
                    {loading ? "Activating Account..." : "Activate Account"}
                  </button>

                  <div className="auth-footer">
                    <p className="auth-secure-note">
                      Your setup link is valid for 30 minutes and can only be
                      used once.
                    </p>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      </div>

      <div
        className={`auth-polygon-overlay ${
          transitionPhase !== "idle" ? `is-${transitionPhase}` : ""
        }`}
        aria-hidden="true"
      >
        <div className="auth-polygon">
          <div className="auth-polygon-inner" />
        </div>
      </div>

      <footer className="auth-copyright">
        © {new Date().getFullYear()} {platformName}. All rights reserved.
      </footer>
    </main>
  );
}
