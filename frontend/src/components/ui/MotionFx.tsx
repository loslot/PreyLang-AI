"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Site-wide motion layer (one place, no per-page edits):
 * - cards inside <main> rise into view when scrolled to, staggered within their row;
 * - a soft spotlight follows the pointer over cards; `[data-tilt]` elements tilt in 3D;
 * - whole numbers in `.num` count up the first time they appear.
 *
 * Hydration-safe: it never changes the attributes of React-rendered elements. Reveals use the Web
 * Animations API (no class or style attribute), pointer positions live on <html> (which already has
 * suppressHydrationWarning), and nothing starts until the page has loaded and hydrated.
 * Skipped on the ranger page and the Mini App (cheap phones) and with reduced motion. Content
 * animated by GSAP <Reveal> is left alone. Opt out anywhere with `data-no-fx`.
 */
const CARD = "main .border.bg-panel, main .border.bg-raised, main [data-fx]";
const SKIP = "[data-no-fx], .maplibregl-map, header, nav, [role='dialog'], dialog, [style*='opacity']";
const OFF_PATHS = [/^\/r\//, /^\/mini/];
const HIDDEN: Keyframe = { opacity: 0, transform: "translateY(22px) scale(0.985)", filter: "blur(4px)" };
const SHOWN: Keyframe = { opacity: 1, transform: "none", filter: "blur(0)" };

function afterHydration(run: () => void): () => void {
  let cancelled = false;
  let idle: number | undefined;
  const go = () => {
    // Two frames after load: React has committed the hydrated tree by then.
    idle = requestAnimationFrame(() => requestAnimationFrame(() => !cancelled && run()));
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", go);
    if (idle) cancelAnimationFrame(idle);
  };
}

export function MotionFx() {
  const path = usePathname() ?? "";

  useEffect(() => {
    if (OFF_PATHS.some((re) => re.test(path))) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    let teardown = () => {};

    const stopWaiting = afterHydration(() => {
      root.classList.add("fx");
      const seen = new WeakSet<Element>();
      const counted = new WeakSet<Element>();
      const pending = new Map<Element, Animation>();

      const countUp = (scope: Element) => {
        scope.querySelectorAll(".num").forEach((el) => {
          const node = el.firstChild;
          if (counted.has(el) || el.childNodes.length !== 1 || node?.nodeType !== Node.TEXT_NODE) return;
          const text = node.nodeValue ?? "";
          if (!/^\d{1,3}(,\d{3})+$|^\d+$/.test(text.trim())) return;
          counted.add(el);
          const target = Number(text.replace(/,/g, ""));
          if (target < 10) return;
          const fmt = (n: number) => (text.includes(",") ? n.toLocaleString("en-US") : String(n));
          const start = performance.now();
          let last = fmt(0);
          node.nodeValue = last;
          const step = (now: number) => {
            if (node.nodeValue !== last) return; // React changed it: keep React's value
            const p = Math.min(1, (now - start) / 900);
            last = p < 1 ? fmt(Math.round(target * (1 - Math.pow(1 - p, 3)))) : text;
            node.nodeValue = last;
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      };

      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (!e.isIntersecting) return;
            io.unobserve(e.target);
            const anim = pending.get(e.target);
            pending.delete(e.target);
            if (anim) {
              anim.play();
              anim.finished.then(() => anim.cancel()).catch(() => undefined);
            }
            countUp(e.target);
          });
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
      );

      const scan = () => {
        const all = Array.from(document.querySelectorAll<HTMLElement>(CARD));
        all.forEach((el) => {
          if (seen.has(el)) return;
          seen.add(el);
          if (el.closest(SKIP) || all.some((o) => o !== el && o.contains(el))) return;
          const i = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
          const anim = el.animate([HIDDEN, SHOWN], {
            duration: 700,
            delay: Math.min(i, 6) * 60,
            easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
            fill: "backwards",
          });
          anim.pause(); // holds the hidden first frame until the card is scrolled to
          pending.set(el, anim);
          io.observe(el);
        });
        document.querySelectorAll("main .num").forEach((n) => {
          if (!n.closest(SKIP) && !Array.from(pending.keys()).some((p) => p.contains(n))) countUp(n.parentElement ?? n);
        });
      };

      let t: number | undefined;
      const mo = new MutationObserver(() => {
        window.clearTimeout(t);
        t = window.setTimeout(scan, 120);
      });
      scan();
      const main = document.querySelector("main");
      if (main) mo.observe(main, { childList: true, subtree: true });

      // Pointer position for the spotlight (viewport px) and the tilt (-0.5..0.5 within the hovered element).
      const move = (ev: PointerEvent) => {
        root.style.setProperty("--fx-x", `${ev.clientX}px`);
        root.style.setProperty("--fx-y", `${ev.clientY}px`);
        const tilt = (ev.target as Element | null)?.closest("[data-tilt]");
        if (tilt) {
          const r = tilt.getBoundingClientRect();
          root.style.setProperty("--fx-tx", ((ev.clientX - r.left) / r.width - 0.5).toFixed(3));
          root.style.setProperty("--fx-ty", ((ev.clientY - r.top) / r.height - 0.5).toFixed(3));
        }
      };
      window.addEventListener("pointermove", move, { passive: true });

      teardown = () => {
        io.disconnect();
        mo.disconnect();
        window.clearTimeout(t);
        window.removeEventListener("pointermove", move);
        pending.forEach((a) => a.cancel());
        root.classList.remove("fx");
      };
    });

    return () => {
      stopWaiting();
      teardown();
    };
  }, [path]);

  return null;
}
