export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-4 md:px-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-mist">{title}</h1>
        {sub && <p className="text-sm text-moss">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export const BTN = "surface inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium disabled:opacity-50";
export const BTN_PRIMARY = `${BTN} bg-signal text-night`;
export const BTN_GHOST = `${BTN} border border-line text-mist`;
export const INPUT = "min-h-11 rounded-md border border-line bg-canopy px-3 text-sm text-mist placeholder:text-moss/70";
