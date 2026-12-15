"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AuthForms({ view, transitionTo, isAnimating }) {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shiftCode, setShiftCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(event) {
    event.preventDefault();

    if (loading || isAnimating) return;

    setError("");

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }

    if (shiftCode && !/^\d{6}$/.test(shiftCode)) {
      setError("Shift code must contain exactly 6 digits.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          email: email.trim(),
          password: password || undefined,
          shiftCode: shiftCode || undefined,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setError(result.message || "Unable to login. Please try again.");
        return;
      }

      sessionStorage.setItem("queuely_admin_intro", "true");

      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (view === "signup") {
    return (
      <section className="auth-content">
        <div className="auth-heading">
          <span className="auth-eyebrow">QUEUELY ACCOUNT ACCESS</span>

          <h1>Join Queuely</h1>

          <p>
            Your clinic administrator has invited you to access the Queuely
            management portal.
          </p>
        </div>

        <div className="auth-invitation-panel">
          <div className="auth-invitation-icon">✦</div>

          <h2>Have an invitation?</h2>

          <p>
            Use the secure account activation link sent to your registered email
            address to set up your password.
          </p>

          <button
            type="button"
            className="auth-submit"
            disabled={isAnimating}
            onClick={() => router.push("/setup-password")}
          >
            Activate Your Account →
          </button>
        </div>

        <div className="auth-footer">
          <p>
            Already have an account?{" "}
            <button
              type="button"
              className="auth-switch-link hover:underline"
              disabled={isAnimating}
              onClick={() => transitionTo("login")}
            >
              Login
            </button>
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="auth-content">
      <div className="auth-heading">
        <span className="auth-eyebrow">QUEUELY MANAGEMENT PORTAL</span>

        <h1>Welcome Back</h1>

        <p>
          Sign in to manage your clinic operations and keep everything running
          smoothly.
        </p>
      </div>

      <form onSubmit={handleLogin} className="auth-form">
        <div className="auth-field">
          <label htmlFor="email">Email Address</label>

          <input
            id="email"
            type="email"
            placeholder="Enter your email address"
            autoComplete="username"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            disabled={loading || isAnimating}
          />
        </div>

        <div className="auth-field">
          <label htmlFor="password">
            Password <span>(Owner / Super Admin)</span>
          </label>

          <div className="auth-password-wrapper">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={loading || isAnimating}
            />

            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              disabled={loading || isAnimating}
            >
              {showPassword ? "HIDE" : "SHOW"}
            </button>
          </div>
        </div>

        <div className="auth-field">
          <label htmlFor="shiftCode">
            Daily Shift Code <span>(Receptionist)</span>
          </label>

          <input
            id="shiftCode"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            placeholder="Enter your 6-digit shift code"
            autoComplete="one-time-code"
            maxLength={6}
            value={shiftCode}
            onChange={(event) =>
              setShiftCode(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            disabled={loading || isAnimating}
          />

          <p className="text-xs text-slate-500">
            Receptionists should leave the password field empty and enter their
            active shift code.
          </p>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="auth-submit"
          disabled={loading || isAnimating}
        >
          {loading ? "Signing In..." : "Login"}
          {!loading && <span aria-hidden="true"> →</span>}
        </button>
      </form>

      <div className="auth-footer">
        <p>
          New to Queuely?{" "}
          <button
            type="button"
            className="auth-switch-link hover:underline"
            disabled={loading || isAnimating}
            onClick={() => transitionTo("signup")}
          >
            Sign Up
          </button>
        </p>

        <p className="auth-secure-note">
          Secure access for authorized clinic personnel.
        </p>
      </div>
    </section>
  );
}
