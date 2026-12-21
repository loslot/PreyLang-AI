"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** sessionStorage key: the splash plays once per browser session. Also read by the inline script in app/layout.tsx. */
export const SPLASH_KEY = "preylang_splash";

/** When the lockup starts flying to the header logo (ms after load). The CSS reveal finishes before this. */
const HOLD_MS = 2300;
const FLY_MS = 850;

const WORD = "PreyLang";

/**
 * Cinematic logo intro, shown when the site is first opened in a session:
 * dark vignette → mark resolves from blur → letters reveal one by one with a light sweep →
 * the whole lockup flies into the page's own header logo ([data-brand-logo]) while the backdrop fades.
 *
 * Rendered in the server HTML so it covers the page from the first paint. The inline script in the root
 * layout sets html[data-splash-seen] before paint when it already played, and CSS hides it.
 * Click or any key skips straight to the flight.
 */
/** The Telegram Mini App has its own welcome screen with the mascot. */
export function Splash() {
  return usePathname().startsWith("/mini") ? null : <SplashIntro />;
}

function SplashIntro() {
  const [done, setDone] = useState(false);
  const lockup = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLImageElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  useEffect(() => {
    const html = document.documentElement;
    if (html.dataset.splashSeen) {
      setDone(true);
      return;
    }
    try {
      window.sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      /* private mode: plays again next time, harmless */
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const finish = () => {
      html.dataset.splashSeen = "1"; // shows the header logos again (hidden while the intro plays)
      setDone(true);
    };

    const leave = () => {
      if (leaving.current) return;
      leaving.current = true;
      const el = root.current;
      const box = lockup.current;
      const img = mark.current;
      if (!el || !box || !img) return finish();
      el.classList.add("splash-leaving");

      // Find the header logo the page is showing (first visible one near the top) and fly into it.
      const target = Array.from(document.querySelectorAll<HTMLElement>("[data-brand-logo]"))
        .map((n) => n.getBoundingClientRect())
        .find((r) => r.width > 0 && r.top >= 0 && r.top < 160);
      const from = img.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      const fade = el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: reduce ? 300 : FLY_MS * 0.8,
        delay: reduce ? 0 : FLY_MS * 0.25,
        easing: "ease-out",
        fill: "forwards",
      });

      if (target && !reduce) {
        const scale = target.height / from.height;
        const ox = from.left + from.width / 2 - boxRect.left;
        const oy = from.top + from.height / 2 - boxRect.top;
        const dx = target.left + target.width / 2 - (from.left + from.width / 2);
        const dy = target.top + target.height / 2 - (from.top + from.height / 2);
        box.style.transformOrigin = `${ox}px ${oy}px`;
        box.animate([{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }], {
          duration: FLY_MS,
          easing: "cubic-bezier(0.65, 0, 0.35, 1)",
          fill: "forwards",
        });
      }
      fade.onfinish = finish;
    };

    const hold = window.setTimeout(leave, reduce ? 800 : HOLD_MS);
    window.addEventListener("keydown", leave);
    const el = root.current;
    el?.addEventListener("click", leave);
    return () => {
      window.clearTimeout(hold);
      window.removeEventListener("keydown", leave);
      el?.removeEventListener("click", leave);
    };
  }, []);

  if (done) return null;

  return (
    <div ref={root} className="splash" role="presentation">
      <span aria-hidden className="splash-vignette" />
      <div className="splash-center">
        <div ref={lockup} className="splash-lockup">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={mark} src="/logo-mark.png" alt="" width={256} height={256} className="splash-mark" />
          <p className="splash-name" lang="en" aria-label="PreyLang AI">
            {WORD.split("").map((c, i) => (
              <span key={i} aria-hidden className="splash-ch" style={{ "--i": i } as React.CSSProperties}>
                {c}
              </span>
            ))}
            <span aria-hidden className="splash-ch splash-ai" style={{ "--i": WORD.length + 1 } as React.CSSProperties}>
              AI
            </span>
            <span aria-hidden className="splash-shine" />
          </p>
        </div>
        {/* Both languages: the intro plays before the saved language is known. */}
        <p className="splash-welcome">
          <span lang="km">សូមស្វាគមន៍មកកាន់</span>
          <span aria-hidden className="splash-dot">·</span>
          <span lang="en">Welcome to PreyLang AI</span>
        </p>
      </div>
    </div>
  );
}
