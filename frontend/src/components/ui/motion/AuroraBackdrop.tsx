/**
 * Hero background: slow forest-green / sky aurora + drifting light particles.
 * CSS-only (transform/opacity), so it is cheap and stops under reduced motion (see globals.css).
 * Uses the cool palette only: warm colours are reserved for fire data.
 */

// Fixed positions (no Math.random) so server and client render the same markup.
const PARTICLES = [
  [6, 14, 0], [13, 20, 6], [19, 17, 2.5], [27, 23, 9], [34, 15, 4], [41, 21, 11],
  [48, 18, 1.5], [55, 25, 7.5], [62, 16, 3.5], [69, 22, 10], [76, 19, 5], [83, 24, 12],
  [90, 17, 2], [96, 21, 8],
] as const; // [left %, duration s, delay s]

export function AuroraBackdrop({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`aurora pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <span className="aurora-blob aurora-blob--a" />
      <span className="aurora-blob aurora-blob--b" />
      <span className="aurora-blob aurora-blob--c" />
      <span className="aurora-sweep" />
      {PARTICLES.map(([left, dur, delay], i) => (
        <span
          key={i}
          className="aurora-particle"
          style={
            {
              left: `${left}%`,
              animationDuration: `${dur}s`,
              animationDelay: `-${delay}s`,
              "--drift": `${(i % 2 ? 1 : -1) * (12 + (i % 4) * 8)}px`,
              "--size": `${2 + (i % 3)}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
