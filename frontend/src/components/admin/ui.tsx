"use client";

import { num } from "@/lib/format";
import type { LucideIcon } from "lucide-react";
import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/* ---------- Card ---------- */

export const CARD = "rounded-card border border-edge bg-panel shadow-card";

export function Card({
  as: Tag = "section",
  className = "",
  children,
  ...rest
}: {
  as?: "section" | "div" | "aside" | "article";
  className?: string;
  children: React.ReactNode;
  ref?: React.Ref<HTMLElement>;
} & React.HTMLAttributes<HTMLElement>) {
  // One element type for the ref; the tag only changes semantics.
  const El = Tag as "section";
  return (
    <El className={`${CARD} ${className}`} {...rest}>
      {children}
    </El>
  );
}

/** Card title row: 32px soft icon box, 16px title, optional right slot, bottom border. */
export function CardHeader({
  icon: Icon,
  title,
  sub,
  right,
  iconClass = "bg-raised text-accent",
  border = true,
  id,
  size = "md",
}: {
  /** "lg": the home page look (40px icon tile, 18px title, roomier). */
  size?: "md" | "lg";
  icon?: LucideIcon;
  title: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  iconClass?: string;
  border?: boolean;
  id?: string;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${size === "lg" ? "px-6 pb-5 pt-6 md:px-7 md:pt-7" : "px-6 py-5"} ${border ? "border-b border-edge" : ""}`}>
      {Icon && (
        <span aria-hidden className={`grid shrink-0 place-items-center ${size === "lg" ? "h-10 w-10 rounded-xl" : "h-8 w-8 rounded-[9px]"} ${iconClass}`}>
          <Icon className={size === "lg" ? "h-5 w-5" : "h-[18px] w-[18px]"} strokeWidth={1.9} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <h2 id={id} className={`font-semibold text-text ${size === "lg" ? "text-[18px]" : "text-[17px]"}`}>
          {title}
        </h2>
        {sub && <p className={`text-muted ${size === "lg" ? "mt-0.5 text-[13px]" : "text-[13px]"}`}>{sub}</p>}
      </div>
      {right && <div className="ml-auto flex flex-wrap items-center gap-2 text-[13px] text-muted">{right}</div>}
    </div>
  );
}

/* ---------- KPI and stat tiles ---------- */

export function Kpi({
  label,
  value,
  sub,
  icon: Icon,
  hot = false,
  loading = false,
  valueClass = "",
  className = "",
  look = "tile",
}: {
  /** "home": the home page stat card (round icon on the left, big number, label below). */
  look?: "tile" | "home";
  className?: string;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: LucideIcon;
  /** Fire orange number: only for "Fires today". */
  hot?: boolean;
  loading?: boolean;
  valueClass?: string;
}) {
  if (look === "home") {
    return (
      <div className={`${CARD} flex min-w-0 items-center gap-4 p-5 md:p-6 ${className}`}>
        {Icon && (
          <span aria-hidden className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${hot ? "bg-warn-soft text-fire" : "bg-raised text-accent"}`}>
            <Icon className="h-6 w-6" strokeWidth={1.9} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {loading ? (
            <span className="block h-8 w-16 animate-pulse rounded-lg bg-raised" />
          ) : (
            <p className={`num truncate text-[28px] font-semibold leading-none tracking-tight md:text-[30px] ${hot ? "text-fire" : "text-text"} ${valueClass}`}>{typeof value === "number" ? num(value) : value}</p>
          )}
          <p className="mt-2 truncate text-[14px] text-muted">{label}</p>
          {sub && <div className="mt-1 truncate text-[12px] text-faint">{sub}</div>}
        </div>
      </div>
    );
  }
  return (
    <div className={`${CARD} relative overflow-hidden px-5 py-4 sm:px-6 sm:py-5 ${className}`}>
      <p className="relative truncate text-[13px] font-medium text-muted">{label}</p>
      {loading ? (
        <span className="mt-1.5 block h-7 w-16 animate-pulse rounded-lg bg-raised" />
      ) : (
        <p className={`num relative mt-2 truncate text-[24px] font-semibold leading-tight tracking-tight sm:text-[28px] ${hot ? "text-fire" : "text-text"} ${valueClass}`}>{typeof value === "number" ? num(value) : value}</p>
      )}
      {sub && <p className="relative mt-2 truncate text-[13px] text-muted">{sub}</p>}
      {Icon && (
        <Icon aria-hidden className="absolute right-3.5 top-1/2 hidden h-10 w-10 -translate-y-1/2 text-accent opacity-[0.22] sm:block" strokeWidth={1.4} />
      )}
    </div>
  );
}

const TONE = {
  green: "bg-raised text-accent",
  teal: "bg-secondary-soft text-secondary",
  red: "bg-danger-soft text-danger",
  amber: "bg-amber-soft text-amber",
} as const;

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "green",
  loading = false,
}: {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  tone?: keyof typeof TONE;
  loading?: boolean;
}) {
  return (
    <div className={`relative flex items-center gap-3.5 overflow-hidden rounded-card border border-edge px-6 py-5 ${TONE[tone]}`}>
      <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-[14px] bg-panel">
        <Icon className="h-7 w-7" strokeWidth={1.9} />
      </span>
      <div className="relative min-w-0">
        <p className="truncate text-base font-semibold">{label}</p>
        {loading ? (
          <span className="mt-1 block h-5 w-12 animate-pulse rounded bg-panel/70" />
        ) : (
          <div className="num mt-0.5 truncate text-lg font-bold leading-tight text-text">{typeof value === "number" ? num(value) : value}</div>
        )}
      </div>
      <Icon aria-hidden className="absolute right-4 h-10 w-10 opacity-[0.18]" strokeWidth={1.3} />
    </div>
  );
}

/* ---------- Chips ---------- */

export const CHIP_VARIANT = {
  new: "bg-raised text-accent",
  team: "bg-secondary-soft text-secondary",
  sent: "bg-indigo-soft text-indigo",
  reviewing: "bg-amber-soft text-amber",
  closed: "bg-closed-soft text-muted",
  none: "border-edge text-muted",
  bad: "bg-danger-soft text-danger",
  warn: "bg-warn-soft text-warn",
} as const;
export type ChipVariant = keyof typeof CHIP_VARIANT;

export function Chip({
  variant = "closed",
  icon: Icon,
  className = "",
  style,
  title,
  children,
}: {
  variant?: ChipVariant;
  icon?: LucideIcon;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      title={title}
      style={style}
      className={`inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap rounded-full border border-transparent px-[9px] py-0.5 text-[13px] font-medium ${CHIP_VARIANT[variant]} ${className}`}
    >
      {Icon && <Icon aria-hidden className="h-[13px] w-[13px]" strokeWidth={2} />}
      {children}
    </span>
  );
}

/* ---------- Tables ---------- */

export const TABLE = "w-full border-collapse text-left text-sm";
export const THEAD = "bg-[color-mix(in_srgb,var(--color-raised)_55%,var(--color-panel))]";
export const TH = "whitespace-nowrap border-b border-edge px-5 py-3.5 text-[13px] font-semibold text-muted";
export const TD = "border-b border-edge px-5 py-4 align-middle";
export const TR = "transition-colors hover:bg-raised/50 [&:last-child>td]:border-b-0";

export function TableSkeleton({ rows = 4, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, k) => (
        <tr key={k}>
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className={TD}>
              <span className="block h-3.5 animate-pulse rounded bg-raised" style={{ width: `${50 + ((k + c) % 4) * 12}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/* ---------- Empty state ---------- */

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className = "",
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`px-6 py-14 text-center text-sm text-muted ${className}`}>
      <span aria-hidden className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-[18px] bg-raised text-accent">
        <Icon className="h-[30px] w-[30px]" strokeWidth={1.8} />
      </span>
      <p className="mb-1 text-base font-semibold text-text">{title}</p>
      {children && <div className="mx-auto max-w-md">{children}</div>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/* ---------- Segmented control ---------- */

export function Segmented<V extends string>({
  label,
  value,
  onChange,
  options,
  className = "",
}: {
  label: string;
  value: V;
  onChange: (v: V) => void;
  options: { value: V; label: string; count?: number }[];
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`inline-flex flex-wrap gap-0.5 rounded-[10px] border border-edge bg-panel p-[3px] ${className}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium transition-colors ${
              on ? "bg-accent text-on-accent" : "text-muted hover:bg-raised hover:text-text"
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className="num rounded-full bg-[color-mix(in_srgb,currentColor_18%,transparent)] px-1.5 text-[12px]">{num(o.count)}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Banner ---------- */

export function Banner({
  tone = "warn",
  children,
  className = "",
}: {
  tone?: "warn" | "info";
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = tone === "warn" ? TriangleAlert : Info;
  return (
    <div
      role={tone === "warn" ? "alert" : undefined}
      className={`flex items-start gap-3 rounded-xl border px-5 py-4 text-[13px] leading-relaxed text-text ${
        tone === "warn" ? "border-warn/30 bg-warn-soft" : "border-transparent bg-secondary-soft"
      } ${className}`}
    >
      <Icon aria-hidden className={`mt-px h-[18px] w-[18px] shrink-0 ${tone === "warn" ? "text-warn" : "text-secondary"}`} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ---------- Toast ---------- */

type ToastFn = (message: string, icon?: LucideIcon) => void;
const ToastContext = createContext<ToastFn>(() => undefined);

/** Dark pill at the bottom centre; fades and slides in, hides after 2.4s. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<{ text: string; Icon: LucideIcon; id: number } | null>(null);
  const [on, setOn] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback<ToastFn>((text, Icon = CircleCheck) => {
    window.clearTimeout(timer.current);
    setMsg({ text, Icon, id: Date.now() });
    setOn(true);
    timer.current = window.setTimeout(() => setOn(false), 2400);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const Icon = msg?.Icon;
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-20 left-1/2 z-[99] flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2 rounded-xl bg-text px-4 py-2.5 text-sm text-bg shadow-card transition-[opacity,transform] duration-200 ease-forest md:bottom-6 ${
          on ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0"
        }`}
      >
        {Icon && <Icon aria-hidden className="h-4 w-4 shrink-0" />}
        {msg?.text}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastFn {
  return useContext(ToastContext);
}
