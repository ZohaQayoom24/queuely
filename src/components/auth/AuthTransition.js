"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AuthForms from "@/components/auth/AuthForms";

const CLOSE_DURATION = 650;
const OPEN_DURATION = 700;

export default function AuthTransition({ initialView = "login" }) {
  const [view, setView] = useState(initialView);
  const [phase, setPhase] = useState("idle");
  const timerRef = useRef([]);

  const isAnimating = phase !== "idle";

  const clearTimers = useCallback(() => {
    timerRef.current.forEach((timer) => clearTimeout(timer));
    timerRef.current = [];
  }, []);

  const transitionTo = useCallback(
    (nextView) => {
      if (isAnimating || nextView === view) return;

      if (nextView !== "login" && nextView !== "signup") return;

      clearTimers();
      setPhase("closing");

      const closeTimer = setTimeout(() => {
        setView(nextView);
        setPhase("opening");

        const openTimer = setTimeout(() => {
          setPhase("idle");
          timerRef.current = [];
        }, OPEN_DURATION);

        timerRef.current.push(openTimer);
      }, CLOSE_DURATION);

      timerRef.current.push(closeTimer);
    },
    [view, isAnimating, clearTimers],
  );

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  return (
    <div className={`auth-transition auth-transition-${phase}`}>
      <div className="auth-transition-content">
        <AuthForms
          view={view}
          transitionTo={transitionTo}
          isAnimating={isAnimating}
        />
      </div>

      <div
        className={`auth-polygon-overlay ${
          phase !== "idle" ? `is-${phase}` : ""
        }`}
        aria-hidden="true"
      >
        <div className="auth-polygon">
          <div className="auth-polygon-inner" />
        </div>
      </div>
    </div>
  );
}
