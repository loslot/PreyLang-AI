export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-edge px-4 py-4 md:px-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-text">{title}</h1>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export const BTN = "surface inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium disabled:opacity-50";
export const BTN_PRIMARY = `${BTN} bg-accent text-bg`;
export const BTN_GHOST = `${BTN} border border-edge text-text`;
export const INPUT = "min-h-11 rounded-md border border-edge bg-panel px-3 text-sm text-text placeholder:text-muted/70";

/* Filter-bar controls: one height, radius and border so every filter lines up. */
const FIELD =
  "h-12 w-full rounded-xl border border-edge bg-panel text-[15px] text-text shadow-sm transition-colors hover:border-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";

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
      {icon && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">{icon}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${FIELD} appearance-none truncate pr-10 ${icon ? "pl-11" : "pl-4"}`}
      >
        {children}
      </select>
      <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-text">
        <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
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
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">{icon}</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        className={`${FIELD} pl-11 pr-3 placeholder:text-muted/80`}
      />
    </label>
  );
}
