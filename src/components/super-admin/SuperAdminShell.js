
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";


const navigation = [
  { label: "Dashboard", href: "/super-admin", icon: "▦" },
  { label: "Clinics", href: "/super-admin/clinics", icon: "⌂" },
  { label: "Subscriptions", href: "/super-admin/subscriptions", icon: "◈" },
  {
    label: "Payments",
    icon: "◎",
    children: [
      {
        label: "Payment Records",
        href: "/super-admin/payments",
        icon: "▤",
      },
      {
        label: "Plans & Pricing",
        href: "/super-admin/plans",
        icon: "◈",
      },
    ],
  },
  { label: "Audit Logs", href: "/super-admin/audit-logs", icon: "◷" },
  { label: "Settings", href: "/super-admin/settings", icon: "⚙" },
];



export default function SuperAdminShell({ user, children }) {
  const pathname = usePathname();
  const router = useRouter();

  const [profileOpen, setProfileOpen] = useState(false);
  const [introActive, setIntroActive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const introShouldFinishRef = useRef(false);
  const [paymentsOpen, setPaymentsOpen] = useState(
    pathname.startsWith("/super-admin/payments") ||
      pathname.startsWith("/super-admin/plans"),
  );
  const [platformName, setPlatformName] = useState("Queuely");
  const [previousPathname, setPreviousPathname] = useState(pathname);

  if (pathname !== previousPathname) {
    setPreviousPathname(pathname);
    setMenuOpen(false);
    setProfileOpen(false);
  }

  // Play logo intro only when triggered after successful login
  // Load dynamic platform branding
  useEffect(() => {
    let active = true;

    async function loadPlatformName() {
      try {
        const response = await fetch("/api/super-admin/settings", {
          cache: "no-store",
        });

        const result = await response.json();

        if (
          active &&
          response.ok &&
          result.success &&
          typeof result.settings?.platform_name === "string" &&
          result.settings.platform_name.trim()
        ) {
          setPlatformName(result.settings.platform_name.trim());
        }
      } catch (error) {
        console.error("Unable to load platform branding:", error);
      }
    }

    loadPlatformName();

    window.addEventListener(
      "queuely:platform-settings-updated",
      loadPlatformName,
    );

    return () => {
      active = false;
      window.removeEventListener(
        "queuely:platform-settings-updated",
        loadPlatformName,
      );
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let hideTimer;

    (async () => {
      if (introShouldFinishRef.current) return;

      const shouldPlayIntro =
        sessionStorage.getItem("queuely_admin_intro") === "true";

      if (!shouldPlayIntro) return;

      sessionStorage.removeItem("queuely_admin_intro");
      introShouldFinishRef.current = true;

      await Promise.resolve();

      if (cancelled) return;

      setIntroActive(true);

      hideTimer = window.setTimeout(() => {
        setIntroActive(false);
        introShouldFinishRef.current = false;
      }, 3200);
    })();

    return () => {
      cancelled = true;
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, []);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Logout failed.");
      }

      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error("Logout failed:", error);
      setLoggingOut(false);
      alert("Unable to log out. Please try again.");
    }
  }

  const userName = user?.name || "Super Admin";
  const userInitial = userName.trim().charAt(0).toUpperCase() || "A";

  return (
    <div className="relative min-h-screen overflow-x-hidden text-white bg-stone-200 text-[#f8fafc]">
      {/* Dashboard content - blurred during logo intro */}
      <div
        className={`transition-[filter] duration-500 ${
          introActive ? "blur-md" : "blur-0"
        }`}
      >
        {/* Background atmosphere */}
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-blue-600/15 blur-[130px]" />
          <div className="absolute -right-40 top-40 h-[500px] w-[500px] rounded-full bg-cyan-400/10 blur-[140px]" />
          <div className="absolute bottom-0 left-1/3 h-[350px] w-[500px] rounded-full bg-indigo-500/10 blur-[130px]" />

          <div
            className="absolute inset-0 opacity-[0.035]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />
        </div>

        {/* Mobile sidebar backdrop */}
        {menuOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-40 bg-[#020817]/75 backdrop-blur-sm lg:hidden"
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col border-r border-white/10 bg-[#091831]/95 shadow-[15px_0_60px_rgba(0,0,0,0.25)] backdrop-blur-2xl transition-transform duration-300 lg:translate-x-0 ${
            menuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {/* Logo */}
          <div className="flex h-[100px] items-center justify-between border-b border-white/10 px-6">
            <Link href="/super-admin" className="flex items-center">
              <div className="rounded-2xl border border-white/80 bg-gradient-to-br from-white via-[#eaf5ff] to-[#b9d8f7] p-3 shadow-[0_8px_30px_rgba(80,170,255,0.25),inset_0_2px_5px_rgba(255,255,255,0.9)]">
                <Image
                  src="/brand/Queuely-logo.png"
                  alt="Queuely"
                  width={155}
                  height={48}
                  priority
                  className="h-auto w-[145px] object-contain"
                />
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="rounded-lg px-2 py-1 text-2xl text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
              aria-label="Close sidebar"
            >
              ×
            </button>
          </div>

          {/* Navigation heading */}
          <div className="px-5 pb-3 pt-8">
            <p className="px-3 text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
              Main Menu
            </p>
          </div>

          {/* Navigation */}

          {/* Navigation */}
          <nav className="flex-1 space-y-2 overflow-y-auto px-4">
            {navigation.map((item) => {
              // Expandable Payments group
              if (item.children) {
                const groupActive = item.children.some(
                  (child) =>
                    pathname === child.href ||
                    pathname.startsWith(`${child.href}/`),
                );

                return (
                  <div key={item.label}>
                    <button
                      type="button"
                      onClick={() => setPaymentsOpen((current) => !current)}
                      aria-expanded={paymentsOpen}
                      className={`group flex w-full items-center gap-4 rounded-xl border px-4 py-3.5 text-left text-[15px] font-semibold transition-all duration-200 ${
                        groupActive
                          ? "border-cyan-300/25 bg-gradient-to-r from-blue-500/25 to-cyan-400/10 text-white"
                          : "border-transparent text-white hover:border-white/10 hover:bg-white/[0.06]"
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-lg text-xl ${
                          groupActive
                            ? "bg-cyan-300/15 text-cyan-200"
                            : "bg-white/[0.05] text-slate-400 group-hover:text-cyan-200"
                        }`}
                      >
                        {item.icon}
                      </span>

                      <span>{item.label}</span>

                      <span className="ml-auto text-xs">
                        {paymentsOpen ? "▲" : "▼"}
                      </span>
                    </button>

                    <div
                      className={`grid transition-all duration-300 ease-in-out ${
                        paymentsOpen
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="ml-5 mt-2 space-y-1 border-l border-white/10 pl-3">
                          {item.children.map((child) => {
                            const childActive =
                              pathname === child.href ||
                              pathname.startsWith(`${child.href}/`);

                            return (
                              <Link
                                key={child.href}
                                href={child.href}
                                className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-all duration-200 ${
                                  childActive
                                    ? "bg-cyan-300/10 text-cyan-200"
                                    : "text-slate-400 hover:bg-white/[0.06] hover:text-white"
                                }`}
                              >
                                <span className="text-base">{child.icon}</span>
                                {child.label}

                                {childActive && (
                                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-cyan-300" />
                                )}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // Normal navigation links
              const active =
                item.href === "/super-admin"
                  ? pathname === item.href
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group flex items-center gap-4 rounded-xl border px-4 py-3.5 text-[15px] font-semibold transition-all duration-200 ${
                    active
                      ? "border-cyan-300/25 bg-gradient-to-r from-blue-500/25 to-cyan-400/10 text-white shadow-[0_5px_25px_rgba(14,165,233,0.12)]"
                      : "border-transparent text-slate-400 hover:border-white/10 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg text-xl ${
                      active
                        ? "bg-cyan-300/15 text-cyan-200"
                        : "bg-white/[0.05] text-slate-400 group-hover:text-cyan-200"
                    }`}
                  >
                    {item.icon}
                  </span>

                  {item.label}

                  {active && (
                    <span className="ml-auto h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(103,232,249,0.9)]" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Sidebar bottom label */}
          <div className="border-t border-white/10 px-6 py-5">
            <p className="text-xs font-semibold tracking-wide text-slate-500">
              {platformName.toUpperCase()} ADMINISTRATION
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Platform Control Center
            </p>
          </div>
        </aside>

        {/* Main area */}
        <div className="relative min-h-screen lg:pl-[270px]">
          {/* Header */}
          <header className="sticky top-0 z-30 flex h-[86px] items-center justify-between border-b border-white/10 bg-[#08162c]/80 px-5 backdrop-blur-2xl sm:px-8">
            <div className="flex min-w-0 items-center gap-4">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-xl text-white hover:bg-white/10 lg:hidden"
                aria-label="Open navigation"
              >
                ☰
              </button>

              <div className="min-w-0">
                <p className="hidden text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300/80 sm:block">
                  {platformName} Administration
                </p>

                <h1 className="truncate text-lg font-bold tracking-tight text-white sm:mt-1 sm:text-xl">
                  Platform Overview
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-5">
              {/* System status */}
              <div className="hidden items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-2 sm:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
                <span className="text-xs font-semibold text-emerald-300">
                  System Online
                </span>
              </div>

              {/* Profile dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((current) => !current)}
                  aria-expanded={profileOpen}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2 transition hover:border-cyan-300/25 hover:bg-white/10 sm:px-3"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-200/20 bg-gradient-to-br from-blue-500 to-cyan-500 text-base font-bold text-white shadow-lg shadow-blue-500/20">
                    {userInitial}
                  </span>

                  <span className="hidden text-left sm:block">
                    <span className="block max-w-[145px] truncate text-sm font-bold text-white">
                      {userName}
                    </span>
                    <span className="mt-0.5 block text-xs font-medium text-slate-400">
                      Super Admin
                    </span>
                  </span>

                  <span className="hidden text-xs text-slate-400 sm:block">
                    {profileOpen ? "▲" : "▼"}
                  </span>
                </button>

                {profileOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Close profile menu"
                      onClick={() => setProfileOpen(false)}
                      className="fixed inset-0 z-40 cursor-default"
                    />

                    <div className="absolute right-0 top-[calc(100%+12px)] z-50 w-60 overflow-hidden rounded-2xl border border-white/10 bg-[#10213d] p-2 shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
                      <div className="border-b border-white/10 px-3 py-3">
                        <p className="truncate text-sm font-bold text-white">
                          {userName}
                        </p>
                        <p className="mt-1 truncate text-xs text-slate-400">
                          {user?.email || "Administrator"}
                        </p>
                      </div>

                      <Link
                        href="/super-admin/profile"
                        onClick={() => setProfileOpen(false)}
                        className="mt-2 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                      >
                        <span className="text-lg">◉</span>
                        Profile
                      </Link>

                      <Link
                        href="/super-admin/settings"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                      >
                        <span className="text-lg">⚙</span>
                        Settings
                      </Link>

                      <div className="my-1 border-t border-white/10" />

                      <button
                        type="button"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-rose-300 transition hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span className="text-lg">↪</span>
                        {loggingOut ? "Logging out..." : "Logout"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Page content */}
          <main className="mx-auto flex min-h-[calc(100vh-86px)] w-full max-w-[1700px] flex-col px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
            {children}
          </main>
        </div>
      </div>

      {/* Logo intro overlay - stays clear */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[100] flex items-center justify-center overflow-hidden transition-all duration-[1100ms] ${
          introActive ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <div className="absolute left-1/2 top-1/2 h-[650px] w-[650px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500/[0.12] blur-[110px]" />

        {/* Rotating circular glow */}
        <div
          className={`absolute left-1/2 top-1/2 h-[430px] w-[430px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300/15 shadow-[0_0_100px_rgba(34,211,238,0.08),inset_0_0_80px_rgba(59,130,246,0.08)] ${
            introActive ? "animate-[orbitGlow_8s_linear_infinite]" : ""
          }`}
        />

        <div className="absolute left-1/2 top-1/2 h-[530px] w-[530px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-blue-300/[0.08]" />

        <div
          className={`relative transition-all duration-[1300ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            introActive
              ? "translate-y-0 scale-100 opacity-100"
              : "-translate-y-8 scale-75 opacity-0"
          }`}
        >
          {/* Raised floating logo plaque */}
          <div
            className={`relative rounded-[34px] border border-cyan-100/35 bg-gradient-to-br from-white/[0.24] via-blue-100/[0.12] to-cyan-300/[0.08] p-8 shadow-[0_35px_90px_rgba(0,0,0,0.42),0_0_65px_rgba(34,211,238,0.19),inset_0_2px_0_rgba(255,255,255,0.45),inset_0_-2px_0_rgba(56,189,248,0.15)] backdrop-blur-3xl [transform:perspective(1000px)_rotateX(8deg)_translateY(-12px)] ${
              introActive ? "animate-[logoFloat_3s_ease-in-out_infinite]" : ""
            }`}
          >
            <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent" />

            <div className="pointer-events-none absolute -inset-5 -z-10 rounded-[40px] bg-cyan-400/[0.12] blur-2xl" />

            <div className="pointer-events-none absolute -inset-1 rounded-[35px] border border-white/[0.08]" />

            <Image
              src="/brand/Queuely-logo.png"
              alt=""
              width={280}
              height={90}
              priority
              className="relative h-auto w-55 object-contain drop-shadow-[0_4px_14px_rgba(255,255,255,0.55)] sm:w-70"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
