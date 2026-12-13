"use client";

/**
 * Background inspired by Khmer silk (sampot) prints: a woven border band across the top, and a faint
 * all-over field of leaf motifs that fades away lower down. Brand green, tiled with SVG patterns so it
 * fits any width. Original drawing; purely decorative.
 */
import { useId } from "react";

/** Teardrop leaf (bodhi-like) pointing up: top at ty, height h, half-width w. */
function leaf(cx: number, ty: number, h: number, w: number) {
  return `M${cx},${ty} C${cx + w * 0.9},${ty + h * 0.35} ${cx + w},${ty + h * 0.78} ${cx},${ty + h} C${cx - w},${ty + h * 0.78} ${cx - w * 0.9},${ty + h * 0.35} ${cx},${ty} Z`;
}
const diamond = (cx: number, cy: number, r: number) => `M${cx},${cy - r} L${cx + r},${cy} L${cx},${cy + r} L${cx - r},${cy} Z`;
const dot = (cx: number, cy: number, r: number) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0 Z`;
const bar = (y: number, h: number, w: number) => `M0,${y} H${w} V${y + h} H0 Z`;

/** One 32-unit-wide repeat of the border band (116 tall). */
function bandTile() {
  const W = 32;
  return [
    // top rules and a row of small diamonds
    bar(0, 1.2, W), bar(4, 0.8, W),
    diamond(8, 10, 2.6), diamond(24, 10, 2.6), dot(16, 10, 0.9), dot(0, 10, 0.9), dot(32, 10, 0.9),
    bar(15, 0.8, W),
    // big leaf medallion drawn as an outline, with a flower at its heart
    leaf(16, 19, 36, 12), leaf(16, 24, 27, 8.2),
    leaf(16, 29, 18, 5), dot(16, 41, 1.8),
    diamond(16, 18.5, 1.8),
    // small diamonds where two medallions meet (half on each side of the tile)
    diamond(0, 30, 3), diamond(32, 30, 3), diamond(0, 44, 2), diamond(32, 44, 2),
    // lower rules and diamond row
    bar(58, 0.8, W),
    diamond(8, 63, 2.6), diamond(24, 63, 2.6), dot(16, 63, 0.9), dot(0, 63, 0.9), dot(32, 63, 0.9),
    bar(67, 1.2, W),
    // hanging fringe: a tall spear of stacked diamonds ending in a bud, with shorter ones between
    `M15.4,69 H16.6 V96 H15.4 Z`, diamond(16, 77, 3), diamond(16, 87, 2.4), leaf(16, 94, 20, 4.6),
    `M-0.5,69 H0.5 V80 H-0.5 Z M31.5,69 H32.5 V80 H31.5 Z`,
    leaf(0, 79, 13, 3.2), leaf(32, 79, 13, 3.2), dot(8, 74, 1), dot(24, 74, 1),
  ].join("");
}

/** One repeat of the all-over field: two leaves in staggered rows with small diamonds between. */
function fieldTile() {
  return [
    leaf(12, 6, 18, 6.5), leaf(12, 10, 11, 3.6), dot(12, 18.5, 1.1),
    leaf(36, 34, 18, 6.5), leaf(36, 38, 11, 3.6), dot(36, 46.5, 1.1),
    diamond(36, 14, 2.2), diamond(12, 42, 2.2),
  ].join("");
}

/** soft: quieter top band that fades out behind page titles (used where text sits on the band). */
export function KhmerTextileBackdrop({ soft = false }: { soft?: boolean }) {
  const id = `kt-${useId().replace(/:/g, "")}`;
  // Home page: thin out above the landmark skyline. Elsewhere (soft): stay even all the way down.
  const fade = soft
    ? "linear-gradient(to bottom, transparent 0, transparent 120px, black 200px, black 100%)"
    : "linear-gradient(to bottom, transparent 0, transparent 120px, black 200px, black calc(100% - 480px), rgb(0 0 0 / 0.3) calc(100% - 140px), rgb(0 0 0 / 0.2) 100%)";
  const bandFade = "linear-gradient(to bottom, black 0, black 40%, rgb(0 0 0 / 0.35) 100%)";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden text-accent">
      <svg className="absolute inset-0 h-full w-full opacity-[0.1]" style={{ maskImage: fade, WebkitMaskImage: fade }}>
        <defs>
          <pattern id={`${id}-field`} width={48} height={56} patternUnits="userSpaceOnUse">
            <path d={fieldTile()} fill="currentColor" fillRule="evenodd" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id}-field)`} />
      </svg>
      <svg
        className={`absolute inset-x-0 top-0 h-[116px] w-full ${soft ? "opacity-[0.11]" : "opacity-[0.22]"}`}
        style={soft ? { maskImage: bandFade, WebkitMaskImage: bandFade } : undefined}
      >
        <defs>
          <pattern id={`${id}-band`} width={32} height={116} patternUnits="userSpaceOnUse">
            <path d={bandTile()} fill="currentColor" fillRule="evenodd" />
          </pattern>
        </defs>
        <rect width="100%" height="116" fill={`url(#${id}-band)`} />
      </svg>
    </div>
  );
}

/** The woven border band on its own, filling its box (e.g. behind the footer). */
export function KhmerBand({ className = "" }: { className?: string }) {
  const id = `kb-${useId().replace(/:/g, "")}`;
  return (
    <svg aria-hidden className={`pointer-events-none text-accent ${className}`}>
      <defs>
        <pattern id={id} width={32} height={116} patternUnits="userSpaceOnUse">
          <path d={bandTile()} fill="currentColor" fillRule="evenodd" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
