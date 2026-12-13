import type { LucideIcon } from "lucide-react";

/**
 * Admin page title: a 52px accent tile with the page's nav icon, title + subtitle, actions on the right.
 * Pass the same icon the page uses in ADMIN_NAV.
 */
export function PageHeader({
  title,
  sub,
  icon: Icon,
  children,
}: {
  title: string;
  sub?: React.ReactNode;
  icon?: LucideIcon;
  children?: React.ReactNode;
}) {
  return (
    <header className="fade-up mb-8 flex flex-wrap items-center gap-4 sm:gap-5">
      {Icon && (
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-raised text-accent sm:h-12 sm:w-12">
          <Icon className="h-6 w-6" strokeWidth={1.9} />
        </span>
      )}
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold leading-tight tracking-tight text-text sm:text-[28px]">{title}</h1>
        {sub && <p className="mt-1.5 text-sm leading-relaxed text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 sm:ml-auto">{children}</div>}
    </header>
  );
}

/* Buttons: 40px (32px small), rounded-10, press scale 0.97. */
const BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap border font-medium transition-[background-color,filter,transform] duration-150 ease-forest active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";
const SIZE = { md: "min-h-10 rounded-[10px] px-4 text-sm", sm: "min-h-8 rounded-lg px-2.5 text-[13px]" } as const;
const KIND = {
  default: "border-edge bg-panel text-text hover:bg-raised",
  primary: "border-accent bg-accent text-on-accent hover:brightness-110",
  outline: "border-accent/45 bg-panel text-accent hover:bg-raised",
  danger: "border-danger/40 bg-panel text-danger hover:bg-danger-soft",
  ghost: "border-transparent bg-transparent text-text hover:bg-raised",
} as const;

export type BtnKind = keyof typeof KIND;
export function btn(kind: BtnKind = "default", size: keyof typeof SIZE = "md"): string {
  return `${BASE} ${SIZE[size]} ${KIND[kind]}`;
}

export const BTN = btn("default");
export const BTN_PRIMARY = btn("primary");
export const BTN_GHOST = btn("default");
export const BTN_OUTLINE = btn("outline");
export const BTN_DANGER = btn("danger");
export const BTN_SM = btn("default", "sm");

/* Inputs and selects: 44px, rounded-10, accent focus ring. With a leading icon add pl-10. */
export const INPUT =
  "min-h-11 w-full rounded-[10px] border border-edge bg-panel px-3 text-[15px] text-text placeholder:text-muted/80 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";
export const INPUT_ICON = "pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted";

function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted">
      <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  icon,
  className = "",
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`relative block min-w-0 ${className}`}>
      <span className="sr-only">{label}</span>
      {icon && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted [&>svg]:h-[18px] [&>svg]:w-[18px]">{icon}</span>}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${INPUT} appearance-none truncate pr-10 ${icon ? "pl-10" : ""}`}>
        {children}
      </select>
      <Chevron />
    </label>
  );
}

export function SearchInput({
  label,
  value,
  onChange,
  icon,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  icon: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`relative block min-w-0 ${className}`}>
      <span className="sr-only">{label}</span>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted [&>svg]:h-[18px] [&>svg]:w-[18px]">{icon}</span>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} className={`${INPUT} pl-10`} />
    </label>
  );
}

export { Chevron as SelectChevron };
