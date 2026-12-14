"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/prefs";

const MAX_TILT = 2.5; // degrees: just enough to feel 3D, not enough to distract

/**
 * Sign-in card with subtle depth: a soft shadow and a very small tilt toward the pointer.
 * Tilt only with a mouse/trackpad, and never when reduce motion is on.
 */
export function AuthCard3D({ children, tone = "accent" }: { children: React.ReactNode; tone?: "accent" | "indigo" }) {
  const { reduceMotion } = usePrefs();
  const card = useRef<HTMLDivElement>(null);
  const [fine, setFine] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const on = () => setFine(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const tilt = fine && !reduceMotion;

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const el = card.current;
    if (!tilt || !el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--ry", `${(x * 2 * MAX_TILT).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-y * 2 * MAX_TILT).toFixed(2)}deg`);
    el.dataset.active = "true";
  }

  function leave() {
    const el = card.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.dataset.active = "false";
  }

  return (
    <div className="auth3d" data-tone={tone}>
      <div className="auth3d-enter">
        <div ref={card} className="auth3d-card" onPointerMove={move} onPointerLeave={leave}>
          <div className="auth3d-content">{children}</div>
        </div>
      </div>
    </div>
  );
}
