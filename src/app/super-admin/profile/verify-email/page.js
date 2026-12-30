"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function VerifyEmailPage() {
  const [status, setStatus] = useState("verifying");
  const [message, setMessage] = useState("Verifying your email address...");

  useEffect(() => {
    async function verifyEmail() {
      const token = new URLSearchParams(window.location.hash.slice(1)).get(
        "token",
      );

      window.history.replaceState(null, "", window.location.pathname);

      if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
        setStatus("error");
        setMessage("Invalid or missing verification link.");
        return;
      }

      try {
        const response = await fetch("/api/super-admin/profile/verify-email", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({ token }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Email verification failed.");
        }

        setStatus("success");
        setMessage("Your email address has been verified successfully.");
      } catch (error) {
        setStatus("error");
        setMessage(error.message);
      }
    }

    verifyEmail();
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/10 p-8 text-center shadow-2xl backdrop-blur-xl">
        <h1 className="mb-4 text-2xl font-bold text-white">Queuely</h1>

        <p className="text-slate-200">{message}</p>

        {status === "success" && (
          <Link
            href="/super-admin/profile"
            className="mt-6 inline-block rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white"
          >
            Return to Profile
          </Link>
        )}

        {status === "error" && (
          <Link
            href="/super-admin/profile"
            className="mt-6 inline-block rounded-xl border border-white/20 px-6 py-3 text-white"
          >
            Return to Profile
          </Link>
        )}
      </div>
    </main>
  );
}
