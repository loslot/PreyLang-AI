"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUp, ArrowUpRight, Facebook, Mail, Send } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { P } from "@/lib/publicStrings";
import { CONTACT_EMAIL, FACEBOOK_URL, useTelegramLinks } from "@/lib/social";
import { Logo } from "@/components/ui/TopBar";

const T = {
  tagline: {
    en: "Protecting Cambodia's Forests Through Smart Technology.",
    km: "ការពារព្រៃឈើកម្ពុជា តាមរយៈបច្ចេកវិទ្យាឆ្លាតវៃ។",
  },
  telegram: { en: "Telegram channel", km: "ឆានែល Telegram" },
  bot: { en: "Telegram bot", km: "Bot Telegram" },
  footerNav: { en: "Footer", km: "បាតទំព័រ" },
  explore: { en: "Explore", km: "ស្វែងរក" },
  follow: { en: "Follow us", km: "តាមដានយើង" },
  rights: { en: "All rights reserved.", km: "រក្សាសិទ្ធិគ្រប់យ៉ាង។" },
  openMap: { en: "Open the live fire map", km: "បើកផែនទីភ្លើងផ្ទាល់" },
  source: { en: "Fire data: NASA FIRMS", km: "ទិន្នន័យភ្លើង៖ NASA FIRMS" },
  top: { en: "Back to top", km: "ត្រឡប់ទៅខាងលើ" },
};

/* ── Misty forest ──────────────────────────────────────────────────────────────────────────────────
 * Rows of spruce (and a few broadleaf crowns) climbing out of a valley, each row further back sunk in
 * mist (--forest-mist), fading to nothing at the top so the scene melts into the page above it. Colours come from the
 * --forest-* variables (globals.css): daylight greens in light mode, a night forest in dark mode.
 * Generated once with fixed seeds, so the server and client draw the same scene.
 */
const W = 1440;
const H = 260;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

type Pt = [number, number];
const path = (pts: Pt[]) => `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}Z`;

/**
 * A spruce 100 tall standing on y = 0: a narrow cone whose edge is a run of small drooping branch
 * tips and notches, finer near the leader. Both sides are jittered separately.
 */
function spruce(rand: () => number, w: number) {
  const N = 30;
  const step = 97 / N;
  const side = (dir: number) => {
    const pts: Pt[] = [];
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const y = -100 + t * 97;
      const e = (w / 2) * (0.05 + 0.95 * t ** 0.92) * (0.86 + rand() * 0.26);
      pts.push([dir * e, y + step * 0.35]); // branch tip, drooping a little
      pts.push([dir * e * (0.8 + rand() * 0.08), y + step * 0.45]);
      pts.push([dir * e * (0.9 + rand() * 0.06), y + step * 0.72]); // smaller tuft
      pts.push([dir * e * (0.58 + rand() * 0.14), y + step * 0.92]); // notch towards the trunk
    }
    pts.push([dir * (w / 2) * 0.85, 0]);
    return pts;
  };
  return path([[0, -100], ...side(1), ...side(-1).reverse()]);
}

/**
 * A broadleaf tree 100 tall: a crown built from overlapping clumps of leaves (circles scattered
 * through an egg shape, smaller towards the edge) over a short trunk.
 */
function broadleaf(rand: () => number, w: number) {
  const circle = (cx: number, cy: number, r: number) =>
    `M${r1(cx - r)} ${r1(cy)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0Z`;
  let d = path([[-2, -30], [2, -30], [2.6, 0], [-2.6, 0]]);
  for (let k = 0; k < 26; k++) {
    const a = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand());
    const cx = Math.cos(a) * dist * (w / 2 - 8);
    const cy = -58 + Math.sin(a) * dist * 30 - (1 - dist) * 6;
    d += circle(cx, cy, 13 - dist * 6 + rand() * 3);
  }
  return d;
}

/** The tree designs every row draws from: spruces first, broadleaf crowns last. */
const SPRUCE_KINDS = 7;
const KINDS = [
  ...Array.from({ length: SPRUCE_KINDS }, (_, i) => {
    const rand = rng(301 + i * 13);
    return spruce(rand, 30 + rand() * 10);
  }),
  ...Array.from({ length: 2 }, (_, i) => {
    const rand = rng(911 + i * 7);
    return broadleaf(rand, 62 + rand() * 14);
  }),
];

/** Lower in the middle: the valley the rows climb out of. */
const valley = (x: number, centre: number, spread: number) => Math.exp(-(((x - centre) / spread) ** 2));

type Row = {
  fog: number; // % of mist mixed into the tree colours (0 = full colour)
  ground: (x: number) => number;
  gap: number;
  size: (x: number) => number;
  leaf: number; // share of broadleaf trees
  lit: boolean; // light from the left on each tree
  seed: number;
};

const ROW_DEFS: Row[] = [
  { fog: 80, seed: 3, gap: 8, leaf: 0, lit: false, ground: (x) => 92 + 112 * valley(x, 640, 400), size: () => 28 },
  { fog: 64, seed: 5, gap: 10, leaf: 0, lit: false, ground: (x) => 132 + 88 * valley(x, 800, 360), size: () => 42 },
  { fog: 46, seed: 8, gap: 13, leaf: 0.05, lit: false, ground: (x) => 176 + 54 * valley(x, 700, 400), size: () => 62 },
  { fog: 24, seed: 13, gap: 17, leaf: 0.08, lit: true, ground: (x) => 214 + 26 * valley(x, 720, 460), size: () => 92 },
  {
    fog: 0, seed: 21, gap: 24, leaf: 0.1, lit: true,
    ground: (x) => 262 + 6 * Math.sin(x / 140),
    size: (x) => 110 + 95 * (1 - valley(x, 720, 520)),
  },
];

type Tree = { kind: number; x: number; y: number; sx: number; sy: number; shade: number };

const ROWS = ROW_DEFS.map((row, ri) => {
  const rand = rng(row.seed);
  const trees: Tree[] = [];
  for (let x = -40; x < W + 40; x += row.gap * (0.55 + rand() * 0.8)) {
    const leaf = rand() < row.leaf;
    const h = row.size(x) * (leaf ? 0.5 + rand() * 0.2 : 0.6 + rand() * 0.7);
    const kind = leaf ? SPRUCE_KINDS + Math.floor(rand() * 2) : Math.floor(rand() * SPRUCE_KINDS);
    const sy = h / 100;
    const sx = sy * (0.9 + rand() * 0.25);
    const y = row.ground(x) + 2 + rand() * row.gap * 0.6;
    trees.push({ kind, x: r1(x), y: r1(y), sx: Math.round(sx * 1000) / 1000, sy: Math.round(sy * 1000) / 1000, shade: leaf ? 2 : Math.floor(rand() * 2) });
  }
  // Higher on the slope = further away: draw those first.
  trees.sort((p, q) => p.y - q.y);

  let floor = `M0 ${H}`;
  for (let x = 0; x <= W; x += 40) floor += `L${x} ${r1(row.ground(x) + 1)}`; // just above every tree base, so no sky shows between them
  floor += `L${W} ${H}Z`;
  const top = Math.min(...Array.from({ length: 37 }, (_, i) => row.ground(i * 40))) - row.size(0) * 0.9;
  return { ...row, id: ri, trees, floor, fogTop: Math.max(0, r1(top)) };
});

/** The three tree colours (two spruce greens, one broadleaf), faded towards the page by `fog`. */
const SHADES = ["--forest-deep", "--forest-mid", "--forest-leaf"];
const tone = (v: string, fog: number) =>
  fog === 0 ? `var(${v})` : `color-mix(in srgb, var(${v}) ${100 - fog}%, var(--forest-mist))`;

/** Hidden on the full-screen tools. */
const HIDDEN = ["/map", "/mini", "/admin"];

/**
 * The forest rises row by row (back to front) the first time it scrolls into view.
 * "idle" until mounted, so the trees are never hidden without JavaScript or when reduced motion is on.
 */
function useForestRise() {
  const ref = useRef<SVGSVGElement>(null);
  const { reduceMotion } = usePrefs();
  const [anim, setAnim] = useState<"idle" | "wait" | "shown">("idle");
  useEffect(() => {
    const el = ref.current;
    if (!el || reduceMotion || !("IntersectionObserver" in window)) return;
    setAnim("wait");
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setAnim("shown");
        io.disconnect();
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduceMotion]);
  return { ref, anim };
}

export function SiteFooter() {
  const { t, reduceMotion } = usePrefs();
  const forest = useForestRise();
  const path = usePathname();
  const tg = useTelegramLinks();
  if (HIDDEN.some((p) => path === p || path.startsWith(`${p}/`))) return null;

  const links = [
    { href: "/map", label: t(P.map) },
    { href: tg.channel, label: t(T.telegram), external: true },
    { href: tg.bot, label: t(T.bot), external: true },
    { href: "/about", label: t(P.about) },
  ];
  const handle = (url: string) => `@${url.replace(/\/+$/, "").split("/").pop()}`;
  const socials = [
    { href: tg.channel, label: "Telegram", note: handle(tg.channel), Icon: Send },
    { href: FACEBOOK_URL, label: "Facebook", note: "PreyLang-AI", Icon: Facebook },
    { href: CONTACT_EMAIL && `mailto:${CONTACT_EMAIL}`, label: "Gmail", note: CONTACT_EMAIL, Icon: Mail },
  ].filter((s) => s.href);
  const heading = "text-[12px] font-semibold uppercase tracking-[0.16em] opacity-60";
  const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";
  const toTop = () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });

  return (
    <footer className="text-[color:var(--forest-text)]">
      <svg
        aria-hidden
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMax slice"
        ref={forest.ref}
        data-anim={forest.anim}
        className="forest block h-[150px] w-full md:h-[260px]"
      >
        <defs>
          {KINDS.map((d, i) => (
            <path key={i} id={`pl-tree-${i}`} d={d} />
          ))}
          {ROWS.filter((r) => r.lit).flatMap((r) =>
            SHADES.map((v, s) => (
              <linearGradient key={`${r.id}-${s}`} id={`pl-lit-${r.id}-${s}`} x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${tone("--forest-lit", r.fog)} 40%, ${tone(v, r.fog)})` }} />
                <stop offset="0.45" style={{ stopColor: tone(v, r.fog) }} />
                <stop offset="1" style={{ stopColor: tone("--forest-deep", r.fog) }} />
              </linearGradient>
            )),
          )}
          <linearGradient id="pl-fog" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--forest-mist)", stopOpacity: 0 }} />
            <stop offset="0.6" style={{ stopColor: "var(--forest-mist)", stopOpacity: 0.5 }} />
            <stop offset="1" style={{ stopColor: "var(--forest-mist)", stopOpacity: 0.88 }} />
          </linearGradient>
        </defs>
        {ROWS.map((row) => (
          <g key={row.id} className="forest-row" style={{ transitionDelay: `${row.id * 140}ms` }}>
            <path d={row.floor} fill={tone("--forest-deep", row.fog)} />
            {row.trees.map((tr, i) => (
              <use
                key={i}
                href={`#pl-tree-${tr.kind}`}
                transform={`translate(${tr.x} ${tr.y}) scale(${tr.sx} ${tr.sy})`}
                fill={row.lit ? `url(#pl-lit-${row.id}-${tr.shade})` : tone(SHADES[tr.shade], row.fog)}
              />
            ))}
            {/* Fog pooling round the feet of every row but the front one. */}
            {row.fog > 0 && <rect x={0} y={row.fogTop} width={W} height={H - row.fogTop} fill="url(#pl-fog)" />}
          </g>
        ))}
      </svg>
      <div className="-mt-px bg-[var(--forest-deep)]">

      {/* Three columns split by thin lines: brand, links, socials */}
      <div className="mx-auto grid max-w-300 gap-10 px-5 pb-12 pt-6 text-left md:grid-cols-[1.35fr_1fr_1fr] md:gap-0 md:px-10 md:pb-14">
        {/* Brand */}
        <div className="flex min-w-0 flex-col items-start gap-4 md:pr-10">
          <Link href="/" className={`group flex items-center gap-3 rounded-xl ${focus}`}>
            <Logo className="h-11 w-11 rounded-xl bg-white/90 p-1.5 shadow-sm transition-transform duration-200 group-hover:scale-[1.04]" />
            <span className="text-[20px] font-semibold tracking-[-0.02em]" lang="en">PreyLang-AI</span>
          </Link>
          <p className="max-w-xs text-[15px] leading-relaxed opacity-80">{t(T.tagline)}</p>
          <Link
            href="/map"
            className={`group mt-1 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--forest-text)] px-5 text-[14px] font-semibold text-[var(--forest-deep)] shadow-sm transition-[filter] hover:brightness-95 ${focus}`}
          >
            <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-success" />
            {t(T.openMap)}
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Explore */}
        <nav aria-label={t(T.footerNav)} className="flex flex-col items-start gap-4 border-t border-current/15 pt-8 md:border-l md:border-t-0 md:px-10 md:pt-0">
          <p className={heading}>{t(T.explore)}</p>
          <ul className="-mx-3 flex flex-col items-start">
            {links.map((l) => {
              const cls = `group inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-[15px] font-medium opacity-90 transition-[background-color,opacity] hover:bg-black/10 hover:opacity-100 ${focus}`;
              const inner = (
                <>
                  {l.label}
                  {"external" in l ? (
                    <ArrowUpRight aria-hidden className="h-3.5 w-3.5 opacity-50 transition-[opacity,transform] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  ) : (
                    <ArrowRight aria-hidden className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
                  )}
                </>
              );
              return (
                <li key={l.label}>
                  {"external" in l ? (
                    <a href={l.href} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
                  ) : (
                    <Link href={l.href} className={cls}>{inner}</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Follow us */}
        <div className="flex min-w-0 flex-col items-start gap-4 border-t border-current/15 pt-8 md:border-l md:border-t-0 md:pl-10 md:pt-0">
          <p className={heading}>{t(T.follow)}</p>
          <ul className="-mx-3 flex w-full flex-col gap-1">
            {socials.map(({ href, label, note, Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  {...(href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noreferrer" })}
                  className={`group flex min-h-12 items-center gap-3 rounded-xl px-3 py-1.5 transition-colors hover:bg-black/10 ${focus}`}
                >
                  <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-current/15 transition-transform duration-200 group-hover:-translate-y-0.5">
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold leading-tight" lang="en">{label}</span>
                    <span className="block truncate text-[13px] opacity-65" lang="en">{note}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="bg-black/15">
        <div className="mx-auto flex max-w-300 flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-[13px] md:px-10">
          <p className="opacity-80">
            <span lang="en">© 2026 PreyLang-AI.</span> {t(T.rights)}
          </p>
          <p className="opacity-65 md:ml-auto">{t(T.source)}</p>
          <button
            type="button"
            onClick={toTop}
            aria-label={t(T.top)}
            title={t(T.top)}
            className={`grid h-9 w-9 place-items-center rounded-full border border-current/30 transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-black/10 ${focus}`}
          >
            <ArrowUp aria-hidden className="h-4 w-4" />
          </button>
        </div>
      </div>
      </div>
    </footer>
  );
}
