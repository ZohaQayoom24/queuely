"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const navigation = [
  { label: "Overview", href: "/clinic-owner", icon: "▦" },
  { label: "Appointments", href: "/clinic-owner/appointments", icon: "▣" },
  { label: "Live Queue", href: "/clinic-owner/live-queue", icon: "◉" },
  { label: "Services Management", href: "/clinic-owner/services", icon: "✚" },
  { label: "Reports & Analytics", href: "/clinic-owner/reports", icon: "▥" },
  { label: "Clinic Settings", href: "/clinic-owner/settings", icon: "⚙" },
];

const receptionistNavigation = [
  { label: "Overview", href: "/receptionist", icon: "▦" },
  { label: "Appointments", href: "/receptionist/appointments", icon: "▣" },
  { label: "Live Queue", href: "/receptionist/live-queue", icon: "◉" },
  { label: "Services Management", href: "/receptionist/services", icon: "✚" },
  { label: "My Profile", href: "/receptionist/profile", icon: "♙" },
];

export default function ClinicOwnerShell({
  user,
  clinic,
  children,
  isReceptionist = false,
}) {
  const pathname = usePathname();
  const router = useRouter();

  const activeNavigation = isReceptionist ? receptionistNavigation : navigation;

  const dashboardHref = isReceptionist ? "/receptionist" : "/clinic-owner";

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [introActive, setIntroActive] = useState(false);

  // Automatic desktop sidebar behavior
  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 1024px)");

    const handleScreenChange = (event) => {
      setCollapsed(event.matches);
    };

    setCollapsed(desktopQuery.matches);
    desktopQuery.addEventListener("change", handleScreenChange);

    return () => {
      desktopQuery.removeEventListener("change", handleScreenChange);
    };
  }, []);

  function handleSidebarMouseEnter() {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setCollapsed(false);
    }
  }

  function handleSidebarMouseLeave() {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setCollapsed(true);
    }
  }

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  // Login logo intro
  useEffect(() => {
    const shouldPlay =
      sessionStorage.getItem("queuely_owner_intro") === "true" ||
      sessionStorage.getItem("queuely_admin_intro") === "true";

    if (!shouldPlay) return;

    setIntroActive(true);

    const timer = window.setTimeout(() => {
      setIntroActive(false);

      sessionStorage.removeItem("queuely_owner_intro");
      sessionStorage.removeItem("queuely_admin_intro");
    }, 3200);

    return () => window.clearTimeout(timer);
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
      window.alert("Unable to log out. Please try again.");
    }
  }

  const userName =
    user?.name || (isReceptionist ? "Receptionist" : "Clinic Owner");

  const isActive = (href) => {
    if (href === dashboardHref) {
      return pathname === href;
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const activePage =
    activeNavigation.find((item) => isActive(item.href))?.label ||
    (isReceptionist ? "Receptionist Dashboard" : "Clinic Dashboard");

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#f2f7ff] text-[#172b4d]">
      {/* Background atmosphere */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[440px] w-[440px] rounded-full bg-blue-300/20 blur-[130px]" />
        <div className="absolute -right-40 top-40 h-[440px] w-[440px] rounded-full bg-sky-300/20 blur-[140px]" />
        <div className="absolute bottom-0 left-1/3 h-[350px] w-[500px] rounded-full bg-indigo-300/10 blur-[130px]" />
      </div>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-[#102344]/45 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        onMouseEnter={handleSidebarMouseEnter}
        onMouseLeave={handleSidebarMouseLeave}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border border-white/20 bg-gradient-to-b from-[#2563eb] via-[#2f80ed] to-[#38bdf8] shadow-[0_15px_55px_rgba(37,99,235,0.20)] backdrop-blur-2xl transition-[width,transform] duration-500 ease-in-out lg:inset-y-5 lg:left-5 lg:rounded-[28px] ${
          collapsed ? "w-21.5" : "w-67.5"
        } ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Logo */}
        <div
          className={`flex h-[92px] shrink-0 items-center border-b border-white/20 ${
            collapsed ? "justify-center px-3" : "justify-between px-5"
          }`}
        >
          <Link
            href={dashboardHref}
            className="flex min-w-0 items-center justify-center"
            title="Queuely"
          >
            <div
              className={`rounded-2xl border border-white/90 bg-white/90 shadow-[0_8px_25px_rgba(37,99,235,0.12)] ${
                collapsed ? "p-2" : "px-3 py-2"
              }`}
            >
              <Image
                src="/brand/Queuely-logo.png"
                alt="Queuely"
                width={150}
                height={48}
                priority
                className={
                  collapsed
                    ? "h-9 w-9 object-contain"
                    : "h-auto w-[135px] object-contain"
                }
              />
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
            className="rounded-lg px-2 py-1 text-2xl text-white hover:bg-white/20 lg:hidden"
          >
            ×
          </button>
        </div>

        {/* Clinic identity */}
        <div
          className={`border-b border-white/20 py-5 ${
            collapsed ? "px-2" : "px-5"
          }`}
        >
          <div
            className={`flex items-center ${
              collapsed ? "justify-center" : "gap-3"
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/20 text-lg font-bold text-white shadow-md">
              {(clinic?.name || "C").charAt(0).toUpperCase()}
            </div>

            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">
                  {clinic?.name || "My Clinic"}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-white/75">
                  {isReceptionist
                    ? "Receptionist Workspace"
                    : "Clinic Workspace"}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Navigation heading */}
        {!collapsed && (
          <div className="px-6 pb-3 pt-7">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">
              Main Menu
            </p>
          </div>
        )}

        {/* Navigation */}
        <nav
          className={`flex-1 space-y-2 overflow-y-auto ${
            collapsed ? "px-3 pt-6" : "px-4 pt-3"
          }`}
        >
          {activeNavigation.map((item) => {
            const active = isActive(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                onClick={() => setMobileOpen(false)}
                className={`group relative flex items-center rounded-2xl border transition-all duration-300 ${
                  collapsed ? "justify-center px-2 py-3.5" : "gap-3 px-3.5 py-3"
                } ${
                  active
                    ? "border-white !bg-white !text-black shadow-[0_7px_22px_rgba(37,99,235,0.12)]"
                    : "border-transparent !text-white hover:border-white/20 hover:!bg-white/20 hover:!text-white"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl transition-colors ${
                    active ??
                    "bg-slate-100 text-slate-900" ??
                    "bg-white/20 text-white group-hover:bg-white/30"
                  }`}
                >
                  {item.icon}
                </span>

                {!collapsed && (
                  <>
                    <span className="min-w-0 flex-1 text-[15px] font-semibold !text-inherit">
                      {item.label}
                    </span>

                    {active && (
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                    )}
                  </>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar footer */}
        <div
          className={`shrink-0 border-t border-white/20 ${
            collapsed ? "p-3" : "p-4"
          }`}
        >
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title={collapsed ? "Logout" : undefined}
            className={`flex w-full items-center rounded-xl text-sm font-semibold text-white transition hover:bg-white/20 hover:text-white disabled:opacity-50 ${
              collapsed ? "justify-center p-3" : "gap-3 px-3 py-3"
            }`}
          >
            <span className="text-xl">↪</span>
            {!collapsed && (loggingOut ? "Logging out..." : "Logout")}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div
        className={`relative min-h-screen transition-[padding] duration-500 ease-in-out ${
          collapsed ? "lg:pl-[126px]" : "lg:pl-[310px]"
        }`}
      >
        {/* Header */}
        <header className="sticky top-0 z-30 px-4 pt-4 sm:px-6 lg:px-7 lg:pt-5">
          <div className="flex min-h-[76px] items-center justify-between gap-3 rounded-[23px] border border-white/90 bg-[#dcecff]/85 px-4 shadow-[0_8px_30px_rgba(37,99,235,0.08)] backdrop-blur-2xl sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-white/70 text-xl text-blue-700 lg:hidden"
              >
                ☰
              </button>

              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
                  {isReceptionist
                    ? "Receptionist Workspace"
                    : "Clinic Workspace"}
                </p>
                <h1 className="truncate text-base font-bold text-[#172b4d] sm:text-lg">
                  {activePage}
                </h1>
              </div>
            </div>

            {/* Header actions */}
            <div className="flex shrink-0 items-center gap-2">
              {isReceptionist && (
                <Link
                  href="/receptionist/profile"
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                    pathname === "/receptionist/profile"
                      ? "border-blue-300 bg-blue-100 text-blue-800"
                      : "border-blue-200 bg-white/70 text-blue-700 hover:bg-white"
                  }`}
                >
                  <span>♙</span>
                  <span className="hidden sm:inline">My Profile</span>
                </Link>
              )}

              {/* Doctor identity */}
              <div className="hidden text-right sm:block">
                <p className="max-w-[220px] truncate text-sm font-extrabold tracking-wide text-[#172b4d]">
                  {clinic?.doctorName || "Doctor"}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Clinic Doctor
                </p>
              </div>

              <div className="hidden h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-sm font-bold text-white shadow-md shadow-blue-500/20 sm:flex">
                {(clinic?.doctorName || "D").charAt(0).toUpperCase()}
              </div>

              {/* User profile menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((value) => !value)}
                  aria-label="Open profile menu"
                  aria-expanded={profileOpen}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200 bg-white/70 text-lg text-slate-600 transition hover:bg-white"
                >
                  ⋮
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-12 z-50 w-60 rounded-2xl border border-blue-100 bg-white p-4 shadow-[0_15px_45px_rgba(20,50,100,0.16)]">
                    <p className="truncate text-sm font-bold text-[#172b4d]">
                      {userName}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {user?.email}
                    </p>

                    <div className="my-3 border-t border-slate-100" />

                    {isReceptionist && (
                      <Link
                        href="/receptionist/profile"
                        onClick={() => setProfileOpen(false)}
                        className="mb-2 block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
                      >
                        My Profile
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={loggingOut}
                      className="w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      {loggingOut ? "Logging out..." : "Logout"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main
          className={`px-4 pb-8 pt-7 transition-[filter] duration-500 sm:px-6 lg:px-7 ${
            introActive ? "blur-md" : "blur-0"
          }`}
        >
          {children}
        </main>
      </div>

      {/* Login logo intro */}
      {introActive && (
        <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-[#eaf3ff]/30 backdrop-blur-sm">
          <div className="animate-[ownerLogoReveal_1.2s_cubic-bezier(.22,1,.36,1)_both] rounded-[30px] border border-white bg-white/85 p-7 shadow-[0_25px_90px_rgba(37,99,235,0.2)]">
            <Image
              src="/brand/Queuely-logo.png"
              alt="Queuely"
              width={220}
              height={75}
              priority
              className="h-auto w-[190px] object-contain"
            />
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes ownerLogoReveal {
          0% {
            opacity: 0;
            transform: translateY(24px) scale(0.88);
            filter: blur(12px);
          }
          55% {
            opacity: 1;
            transform: translateY(0) scale(1.04);
            filter: blur(0);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
    </div>
  );
}
