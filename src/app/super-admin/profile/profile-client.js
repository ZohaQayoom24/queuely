"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

function InfoCard({ label, value, icon, color = "blue" }) {
  const styles = {
    blue: "border-blue-200/70 bg-blue-50/70 text-blue-600",
    cyan: "border-cyan-200/70 bg-cyan-50/70 text-cyan-600",
    violet: "border-violet-200/70 bg-violet-50/70 text-violet-600",
  };

  return (
    <div className="group rounded-2xl border border-white/90 bg-white/55 p-5 shadow-[0_8px_30px_rgba(35,75,140,0.05)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:bg-white/80 hover:shadow-[0_16px_35px_rgba(35,75,140,0.10)]">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl border text-xl shadow-sm transition-transform duration-300 group-hover:scale-110 ${styles[color]}`}
        >
          {icon}
        </div>

        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-400">{label}</p>
          <p className="mt-1 truncate text-base font-bold text-[#172b4d]">
            {value}
          </p>
        </div>
      </div>
    </div>
  );
}

function Message({ message }) {
  if (!message?.text) return null;

  const success = message.type === "success";

  return (
    <div
      role="status"
      className={`mb-5 rounded-xl border px-4 py-3 text-sm font-medium ${
        success
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      {message.text}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  required = false,
  autoComplete,
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold text-slate-500">
        {label}
      </span>

      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        className="w-full rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-sm font-medium text-[#172b4d] outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
      />
    </label>
  );
}

function SectionHeading({ eyebrow, title, description, icon }) {
  return (
    <div className="mb-7 flex items-center justify-between gap-4">
      <div>
        <span className="text-[10px] font-bold tracking-[0.22em] text-blue-500">
          {eyebrow}
        </span>

        <h2 className="mt-2 text-xl font-bold text-[#172b4d]">{title}</h2>

        <p className="mt-1 text-xs text-slate-400">{description}</p>
      </div>

      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50/70 text-xl text-blue-500 shadow-sm">
        {icon}
      </div>
    </div>
  );
}

function SubmitButton({ children, loading, disabled = false }) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(37,99,235,.20)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_25px_rgba(37,99,235,.25)] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? "Please wait..." : children}
    </button>
  );
}

export default function SuperAdminProfileClient({ initialProfile }) {
  const router = useRouter();

  const [profile, setProfile] = useState({
    ...initialProfile,
    phoneNumber: "",
  });

  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [emailSaving, setEmailSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [profileMessage, setProfileMessage] = useState(null);
  const [emailMessage, setEmailMessage] = useState(null);
  const [passwordMessage, setPasswordMessage] = useState(null);

  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const initial = profile.name.trim().charAt(0).toUpperCase() || "A";

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const response = await fetch("/api/super-admin/profile", {
          cache: "no-store",
          credentials: "same-origin",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Unable to load profile.");
        }

        if (active) {
          setProfile({
            ...result.profile,
            phoneNumber: result.profile.phoneNumber || "",
          });
        }
      } catch (error) {
        if (active) {
          setProfileMessage({
            type: "error",
            text: error.message,
          });
        }
      } finally {
        if (active) setProfileLoading(false);
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, []);

  async function saveProfile(event) {
    event.preventDefault();
    setProfileMessage(null);

    setProfileSaving(true);

    try {
      const response = await fetch("/api/super-admin/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          name: profile.name,
          phoneNumber: profile.phoneNumber,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to update profile.");
      }

      setProfileMessage({
        type: "success",
        text: "Your profile has been updated successfully.",
      });

      router.refresh();
    } catch (error) {
      setProfileMessage({
        type: "error",
        text: error.message,
      });
    } finally {
      setProfileSaving(false);
    }
  }

  async function requestEmailVerification(event) {
    event.preventDefault();
    setEmailMessage(null);

    setEmailSaving(true);

    try {
      const response = await fetch(
        "/api/super-admin/profile/email-verification",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({ newEmail }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to send verification email.");
      }

      setEmailMessage({
        type: "success",
        text: result.message || "Verification email sent successfully.",
      });

      setNewEmail("");
    } catch (error) {
      setEmailMessage({
        type: "error",
        text: error.message,
      });
    } finally {
      setEmailSaving(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setPasswordMessage(null);

    if (newPassword !== confirmPassword) {
      setPasswordMessage({
        type: "error",
        text: "New password and confirmation do not match.",
      });
      return;
    }

    if (newPassword.length < 12) {
      setPasswordMessage({
        type: "error",
        text: "New password must contain at least 12 characters.",
      });
      return;
    }

    setPasswordSaving(true);

    try {
      const response = await fetch("/api/super-admin/profile/password", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to change password.");
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setPasswordMessage({
        type: "success",
        text: "Your password has been changed successfully. Other active sessions have been revoked.",
      });
    } catch (error) {
      setPasswordMessage({
        type: "error",
        text: error.message,
      });
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <div className="sa-profile space-y-8">
      <style>{`
        @keyframes profileFadeUp {
          from { opacity: 0; transform: translateY(18px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes profileFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }

        @keyframes profileGlow {
          0%, 100% { opacity: .35; transform: scale(1); }
          50% { opacity: .7; transform: scale(1.15); }
        }

        .sa-profile .profile-enter {
          animation: profileFadeUp 750ms cubic-bezier(.22,1,.36,1) both;
        }

        .sa-profile .profile-float {
          animation: profileFloat 4s ease-in-out infinite;
        }

        .sa-profile .profile-glow {
          animation: profileGlow 6s ease-in-out infinite;
        }

        .sa-profile .profile-card {
          transition:
            transform .3s ease,
            border-color .3s ease,
            box-shadow .3s ease,
            background .3s ease;
        }

        .sa-profile .profile-card:hover {
          transform: translateY(-3px);
          border-color: rgba(147,197,253,.85);
          background: rgba(255,255,255,.75);
          box-shadow: 0 18px 40px rgba(35,75,140,.10);
        }

        @media (prefers-reduced-motion: reduce) {
          .sa-profile .profile-enter,
          .sa-profile .profile-float,
          .sa-profile .profile-glow {
            animation: none !important;
          }

          .sa-profile .profile-card {
            transition: none !important;
          }
        }
      `}</style>

      {/* Page heading */}
      <section className="profile-enter flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-bold tracking-[0.22em] text-blue-500">
            ACCOUNT MANAGEMENT
          </span>

          <h1 className="mt-2 text-[27px] font-bold tracking-tight text-[#142344] sm:text-[34px]">
            My Profile
          </h1>

          <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-500">
            Manage your personal information and administrator account details
            from one place.
          </p>
        </div>

        <div className="flex w-fit items-center gap-2.5 rounded-2xl border border-white/80 bg-white/60 px-4 py-3 shadow-[0_8px_30px_rgba(40,80,150,0.06)] backdrop-blur-xl">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-lg text-blue-500">
            ◉
          </span>
          <span className="text-sm font-semibold text-slate-700">
            Administrator Account
          </span>
        </div>
      </section>

      {/* Profile overview */}
      <section
        style={{ animationDelay: "100ms" }}
        className="profile-enter profile-card relative isolate overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-6 shadow-[0_12px_40px_rgba(35,75,140,0.07),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl sm:p-8"
      >
        <div className="profile-glow pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full bg-gradient-to-br from-blue-400/20 to-cyan-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 -z-10 h-64 w-64 rounded-full bg-violet-400/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="profile-float relative flex h-24 w-24 shrink-0 items-center justify-center rounded-[28px] border border-white/90 bg-gradient-to-br from-blue-500 via-blue-600 to-cyan-400 text-4xl font-extrabold text-white shadow-[0_12px_35px_rgba(37,99,235,.25)]">
            {initial}
            <span className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-xl border-2 border-white bg-emerald-400 text-sm font-bold text-white shadow-md">
              ✓
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-600">
                Super Administrator
              </span>

              <span className="rounded-full border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                Platform Access
              </span>
            </div>

            <h2 className="mt-4 break-words text-2xl font-bold tracking-tight text-[#142344] sm:text-3xl">
              {profile.name}
            </h2>

            <p className="mt-2 break-all text-sm font-medium text-slate-500">
              {profile.email}
            </p>

            <p className="mt-3 text-xs font-medium text-slate-400">
              Queuely Platform Control Center
            </p>
          </div>

          <div className="hidden h-20 w-20 shrink-0 items-center justify-center rounded-[26px] border border-blue-100/80 bg-gradient-to-br from-blue-50/80 to-cyan-50/80 text-4xl text-blue-400 shadow-inner lg:flex">
            ◉
          </div>
        </div>
      </section>

      {/* Account statistics */}
      <section
        style={{ animationDelay: "180ms" }}
        className="profile-enter grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
      >
        <InfoCard label="Account ID" value={`#${profile.id}`} icon="⌘" />
        <InfoCard
          label="Account Role"
          value="Super Admin"
          icon="◈"
          color="cyan"
        />
        <InfoCard label="Platform" value="Queuely" icon="✦" color="violet" />
      </section>

      {/* Personal information */}
      <section
        style={{ animationDelay: "260ms" }}
        className="profile-enter profile-card relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl sm:p-8"
      >
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-gradient-to-br from-blue-400/10 to-cyan-400/5 blur-3xl" />

        <div className="relative">
          <SectionHeading
            eyebrow="PERSONAL DETAILS"
            title="Personal Information"
            description="Update your registered administrator details."
            icon="◉"
          />

          <Message message={profileMessage} />

          <form onSubmit={saveProfile} className="relative space-y-5">
            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Full Name"
                value={profile.name}
                onChange={(value) =>
                  setProfile((current) => ({ ...current, name: value }))
                }
                placeholder="Enter your full name"
                required
                autoComplete="name"
              />

              <Field
                label="Phone Number (Optional)"
                value={profile.phoneNumber}
                onChange={(value) =>
                  setProfile((current) => ({
                    ...current,
                    phoneNumber: value,
                  }))
                }
                placeholder="Enter your phone number"
                autoComplete="tel"
              />

              <div className="md:col-span-2">
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-slate-500">
                    Current Email Address
                  </span>

                  <input
                    value={profile.email}
                    readOnly
                    className="w-full cursor-not-allowed rounded-xl border border-blue-100 bg-slate-100/70 px-4 py-3 text-sm font-medium text-slate-500 outline-none"
                  />
                </label>

                <p className="mt-2 text-xs text-slate-400">
                  Email address can only be changed after verification.
                </p>
              </div>
            </div>

            <div className="flex justify-end border-t border-blue-100/70 pt-5">
              <SubmitButton loading={profileSaving} disabled={profileLoading}>
                Save Changes
              </SubmitButton>
            </div>
          </form>
        </div>
      </section>

      {/* Email verification */}
      <section
        style={{ animationDelay: "320ms" }}
        className="profile-enter profile-card relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl sm:p-8"
      >
        <SectionHeading
          eyebrow="EMAIL MANAGEMENT"
          title="Change Email Address"
          description="Verify your new email before it replaces your current address."
          icon="✉"
        />

        <Message message={emailMessage} />

        <form onSubmit={requestEmailVerification} className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-slate-500">
                Current Email
              </span>
              <input
                value={profile.email}
                readOnly
                className="w-full cursor-not-allowed rounded-xl border border-blue-100 bg-slate-100/70 px-4 py-3 text-sm font-medium text-slate-500 outline-none"
              />
            </label>

            <Field
              label="New Email Address"
              value={newEmail}
              onChange={setNewEmail}
              type="email"
              placeholder="Enter your new email"
              required
              autoComplete="email"
            />
          </div>

          <div className="flex justify-end border-t border-blue-100/70 pt-5">
            <SubmitButton loading={emailSaving}>
              Send Verification Email
            </SubmitButton>
          </div>
        </form>
      </section>

      {/* Password security */}
      <section
        style={{ animationDelay: "380ms" }}
        className="profile-enter profile-card relative isolate overflow-hidden rounded-[28px] border border-cyan-100/90 bg-gradient-to-r from-white/75 via-blue-50/60 to-cyan-50/60 p-5 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl sm:p-8"
      >
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 h-64 w-64 rounded-full bg-cyan-300/15 blur-3xl" />

        <SectionHeading
          eyebrow="ACCOUNT PROTECTION"
          title="Change Password"
          description="Use your current password to authorize this change."
          icon="⛨"
        />

        <Message message={passwordMessage} />

        <form onSubmit={changePassword} className="relative space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <Field
              label="Current Password"
              value={currentPassword}
              onChange={setCurrentPassword}
              type="password"
              placeholder="Enter current password"
              required
              autoComplete="current-password"
            />

            <div className="hidden md:block" />

            <Field
              label="New Password"
              value={newPassword}
              onChange={setNewPassword}
              type="password"
              placeholder="At least 12 characters"
              required
              autoComplete="new-password"
            />

            <Field
              label="Confirm New Password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              type="password"
              placeholder="Re-enter new password"
              required
              autoComplete="new-password"
            />
          </div>

          <p className="text-xs leading-6 text-slate-400">
            Your new password must contain at least 12 characters. Other active
            sessions will be revoked after a successful password change.
          </p>

          <div className="flex justify-end border-t border-cyan-100/70 pt-5">
            <SubmitButton loading={passwordSaving}>
              Update Password
            </SubmitButton>
          </div>
        </form>
      </section>

      {/* Account security note */}
      <section
        style={{ animationDelay: "420ms" }}
        className="profile-enter rounded-[28px] border border-cyan-100/90 bg-gradient-to-r from-white/75 via-blue-50/60 to-cyan-50/60 p-6 shadow-[0_12px_40px_rgba(35,75,140,0.06)] backdrop-blur-2xl sm:p-7"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-blue-50 text-2xl text-cyan-600 shadow-sm">
            ⛨
          </div>

          <div>
            <span className="text-[10px] font-bold tracking-[0.22em] text-cyan-600">
              ACCOUNT PROTECTION
            </span>

            <h2 className="mt-2 text-lg font-bold text-[#172b4d]">
              Your account is protected
            </h2>

            <p className="mt-2 text-sm leading-7 text-slate-500">
              Keep your contact details up to date and use a strong, unique
              password to protect your administrator account.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer
        style={{ animationDelay: "480ms" }}
        className="profile-enter flex flex-wrap items-center justify-between gap-3 border-t border-white/70 pt-5 text-[10px] font-medium tracking-[0.12em] text-slate-400"
      >
        <span className="font-bold text-blue-500/70">QUEUELY</span>
        <span>ADMINISTRATOR ACCOUNT MANAGEMENT</span>
      </footer>
    </div>
  );
}
