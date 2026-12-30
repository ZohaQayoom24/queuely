
"use client";

import { Button } from "@/components/ui/button";
import { useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import {
  HeartPulse,
  Sun,
  Moon,
  Menu,
  X,
  ArrowUpRight,
} from "lucide-react";

const subscribe = () => () => { };
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function PublicClinicHeader({ clinic, onBookClick }) {
  const { resolvedTheme, setTheme } = useTheme();

  const mounted = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("#about");

  const isDark = mounted && resolvedTheme === "dark";

  const navLinks = [
    { label: "Home", href: "#home" },
    { label: "About", href: "#about" },
    { label: "Doctor", href: "#doctor" },
    { label: "Services", href: "#services" },
    { label: "Contact", href: "#contact" },
  ];

  function handleNavigation() {
    setMenuOpen(false);
  }

  function toggleTheme() {
    setTheme(isDark ? "light" : "dark");
  }

  const glassSurface =
    "border border-white/40 bg-white/[0.20] shadow-[0_8px_35px_rgba(15,23,42,0.10)] backdrop-blur-2xl " +
    "dark:border-white/[0.18] dark:bg-slate-950/[0.22] dark:shadow-[0_8px_40px_rgba(0,0,0,0.22)]";

  const iconButton =
    "h-11 w-11 rounded-full border border-white/50 bg-white/25 text-slate-700 shadow-sm backdrop-blur-xl " +
    "transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-400/60 hover:bg-blue-500/10 hover:text-blue-600 hover:shadow-[0_5px_20px_rgba(37,99,235,0.18)] " +
    "dark:border-white/15 dark:bg-white/[0.07] dark:text-slate-100 dark:hover:border-cyan-300/50 dark:hover:bg-cyan-300/10 dark:hover:text-cyan-200 dark:hover:shadow-[0_5px_22px_rgba(34,211,238,0.16)]";

  const bookButton =
    "h-11 rounded-full border border-white/20 bg-gradient-to-r from-blue-600 to-cyan-500 px-5 text-xs font-bold text-white " +
    "shadow-[0_4px_16px_rgba(37,99,235,0.16)] transition-all duration-300 " +
    "hover:from-blue-700 hover:to-cyan-500 hover:shadow-[0_5px_22px_rgba(37,99,235,0.28)] " +
    "active:brightness-95 disabled:pointer-events-none disabled:opacity-50";

  return (
    <header className="sticky top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
      <div
        className={`relative mx-auto max-w-7xl rounded-full backdrop-saturate-150 transition-all duration-500 ${glassSurface}`}
      >
        {/* Subtle glass reflection */}
        <div className="pointer-events-none absolute inset-x-8 top-0 h-px rounded-full bg-gradient-to-r from-transparent via-white/90 to-transparent dark:via-white/40" />

        <div className="relative flex min-h-[76px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-7">
          {/* Brand */}
          <a
            href="#home"
            onClick={handleNavigation}
            className="group flex min-w-0 items-center gap-3"
          >
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-300/40 bg-gradient-to-br from-blue-600 to-cyan-400 text-white shadow-[0_0_22px_rgba(34,211,238,0.22)] transition-all duration-300 group-hover:rotate-[-6deg] group-hover:scale-105 group-hover:shadow-[0_0_30px_rgba(34,211,238,0.40)]">
              <HeartPulse size={23} strokeWidth={2.2} />
            </span>

            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold tracking-tight text-slate-900 transition-colors dark:text-white sm:text-base">
                {clinic.name}
              </span>

              <span className="mt-0.5 block text-[9px] font-bold tracking-[0.20em] text-blue-700 dark:text-cyan-300">
                HEALTHCARE & WELLNESS
              </span>
            </span>
          </a>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => {
                  setActiveSection(link.href);
                  handleNavigation();
                }}
                className={`group relative rounded-full px-4 py-2.5 text-[13px] font-semibold transition-colors duration-300
                  ${activeSection === link.href
                    ? "text-blue-600 dark:text-cyan-300"
                    : "text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-cyan-300"
                  }
                  after:absolute after:bottom-1.5 after:left-1/2 after:h-[2px] after:-translate-x-1/2 after:rounded-full after:bg-gradient-to-r after:from-blue-500 after:to-cyan-400 after:transition-all after:duration-300
                  ${activeSection === link.href
                    ? "after:w-1/2"
                    : "after:w-0 hover:after:w-1/2"
                  }`}
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Theme Toggle */}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              disabled={!mounted}
              aria-label={
                isDark ? "Switch to light mode" : "Switch to dark mode"
              }
              title={isDark ? "Light mode" : "Dark mode"}
              className={iconButton}
            >
              {isDark ? (
                <Sun
                  size={18}
                  className="transition-transform duration-300 hover:rotate-45"
                />
              ) : (
                <Moon
                  size={18}
                  className="transition-transform duration-300 hover:-rotate-12"
                />
              )}
            </Button>

            {/* Book Appointment */}
            <Button
              type="button"
              disabled={!clinic.queue?.onlineEnabled}
              onClick={onBookClick}
              className={`hidden sm:flex ${bookButton}`}
            >
              Book Appointment
              <ArrowUpRight size={15} />
            </Button>

            {/* Mobile Menu */}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              className={`lg:hidden ${iconButton}`}
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </Button>
          </div>
        </div>

        {/* Mobile Navigation */}
        {menuOpen && (
          <div className="border-t border-white/30 px-4 pb-4 pt-3 dark:border-white/10 lg:hidden">
            <nav className="flex flex-col gap-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => {
                    setActiveSection(link.href);
                    handleNavigation();
                  }}
                  className="rounded-2xl px-4 py-3 text-sm font-semibold text-slate-700 transition-all duration-300 hover:bg-white/50 hover:pl-6 dark:text-slate-200 dark:hover:bg-white/[0.08] dark:hover:text-cyan-200"
                >
                  {link.label}
                </a>
              ))}

              <Button
                type="button"
                disabled={!clinic.queue?.onlineEnabled}
                onClick={() => {
                  setMenuOpen(false);
                  onBookClick();
                }}
                className={`mt-2 w-full ${bookButton}`}
              >
                Book Appointment
                <ArrowUpRight size={16} />
              </Button>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}