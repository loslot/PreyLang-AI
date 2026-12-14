"use client";

/**
 * Cambodian landmark silhouettes for the landing page skyline band. All share one style with the hero
 * temple: brand green (currentColor), a 200-unit tall drawing standing on y=200, small details cut out
 * with a mask, and sugar palms drawn the same way. Original drawings; purely decorative.
 */
import { useId } from "react";
import { Palm, rect } from "./LandingParts";

type Props = { className?: string };

/** Shared frame: masked stone parts (with cut-out details) plus free parts drawn on top (strokes, palms). */
function Frame({
  w,
  id,
  holes,
  maskExtra,
  className = "",
  masked,
  free,
  top,
}: {
  w: number;
  id: string;
  holes: string[];
  maskExtra?: React.ReactNode;
  className?: string;
  masked: React.ReactNode;
  free?: React.ReactNode;
  /** Optional top layer with its own cut-outs (drawn above everything else). */
  top?: { holes: string[]; content: React.ReactNode };
}) {
  const maskId = `${id}-${useId().replace(/:/g, "")}`;
  return (
    <svg aria-hidden viewBox={`0 0 ${w} 200`} preserveAspectRatio="xMidYMax meet" className={`pointer-events-none text-accent ${className}`}>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height="200">
          <rect width={w} height="200" fill="white" />
          <path d={holes.join("")} fill="black" />
          {maskExtra}
        </mask>
        {top && (
          <mask id={`${maskId}-top`} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height="200">
            <rect width={w} height="200" fill="white" />
            <path d={top.holes.join("")} fill="black" />
          </mask>
        )}
      </defs>
      <g fill="currentColor">
        <g mask={`url(#${maskId})`}>{masked}</g>
        {free}
        {top && <g mask={`url(#${maskId}-top)`}>{top.content}</g>}
      </g>
    </svg>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/* ------------------------------------------------------------- sugar palms */

/** Fan crown of a sugar palm with a skirt of hanging dry fronds. */
function FanCrown({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const fronds = [];
  for (let a = -175; a <= -5; a += 11) fronds.push(a);
  return (
    <g>
      {fronds.map((a) => (
        <ellipse key={a} cx={x} cy={y} rx={17 * s} ry={2.1 * s} transform={`rotate(${a} ${x} ${y}) translate(${15 * s} 0)`} />
      ))}
      {[-150, -30, 160, 20].map((a) => (
        <ellipse key={`d${a}`} cx={x} cy={y} rx={14 * s} ry={1.8 * s} transform={`rotate(${a} ${x} ${y}) translate(${12 * s} 0)`} />
      ))}
      {Array.from({ length: 9 }, (_, k) => {
        const dx = (k - 4) * 2.6 * s;
        return <path key={`s${k}`} d={`M${x + dx - 1.4 * s},${y} L${x + dx * 1.15},${y + (14 + (k % 3) * 3) * s} L${x + dx + 1.4 * s},${y} Z`} />;
      })}
      <circle cx={x} cy={y + 1} r={5.5 * s} />
    </g>
  );
}

/** Three tall sugar palms from one root (Cambodia's national tree), with smaller palms in the distance. */
export function SugarPalms({ className }: Props) {
  return (
    <Frame
      w={200}
      id="lm-palms"
      holes={[]}
      className={className}
      masked={
        <>
          <path d={rect(0, 194, 200, 6)} />
          <ellipse cx={100} cy={195} rx={10} ry={4} />
        </>
      }
      free={
        <>
          <path d="M97,196 C86,150 70,92 56,46" {...line} strokeWidth={4.6} />
          <path d="M100,196 C100,150 101,104 100,68" {...line} strokeWidth={4} />
          <path d="M103,196 C119,150 133,92 141,34" {...line} strokeWidth={4.8} />
          <FanCrown x={56} y={44} />
          <FanCrown x={100} y={66} s={0.85} />
          <FanCrown x={141} y={32} s={1.05} />
          <Palm x={176} h={60} s={0.55} />
          <Palm x={192} h={54} s={0.5} />
          <circle cx={16} cy={190} r={7} />
          <circle cx={26} cy={192} r={5} />
        </>
      }
    />
  );
}

/* --------------------------------------------------------------- durian */

/** Kampot's durian monument: spiky durian with a jointed stem, fruits and leaves on a woven basket, posts and chain. */
export function DurianMonument({ className }: Props) {
  const holes: string[] = [];
  // Woven net on the basket
  for (let x = 14; x < 186; x += 14) {
    holes.push(`M${x},136 L${x + 1.4},136 L${x + 15.4},160 L${x + 14},160 Z`, `M${x + 14},136 L${x + 15.4},136 L${x + 1.4},160 L${x},160 Z`);
  }
  // Spike texture on the durian body (small diamonds inside the egg shape)
  for (let y = 54; y <= 126; y += 8) {
    for (let x = 70 + ((y / 8) % 2) * 4; x <= 130; x += 8) {
      if (((x - 100) / 33) ** 2 + ((y - 88) / 43) ** 2 < 0.82) holes.push(`M${x},${y - 2.2} L${x + 2.2},${y} L${x},${y + 2.2} L${x - 2.2},${y} Z`);
    }
  }
  holes.push(rect(96, 24, 8, 1.4), rect(96, 34, 8, 1.4)); // stem joints
  for (const [cx, cy] of [[52, 122], [66, 126], [60, 113], [82, 127], [44, 127]]) holes.push(rect(cx - 2, cy - 4, 1.6, 1.6)); // fruit highlights

  // Spikes around the outline
  const spikes: string[] = [];
  for (let a = -168; a <= 168; a += 14) {
    const t = ((a - 90) * Math.PI) / 180;
    const bx = 100 + Math.cos(t) * 35;
    const by = 88 + Math.sin(t) * 45;
    const nx = Math.cos(t);
    const ny = Math.sin(t);
    spikes.push(`M${(bx - ny * 3).toFixed(1)},${(by + nx * 3).toFixed(1)} L${(bx + nx * 6).toFixed(1)},${(by + ny * 6).toFixed(1)} L${(bx + ny * 3).toFixed(1)},${(by - nx * 3).toFixed(1)} Z`);
  }
  // Grass rim along the top of the basket
  let grass = "M12,136";
  for (let x = 12; x < 188; x += 6) grass += ` Q${x + 3},${124 + ((x / 6) % 2) * 2} ${x + 6},${132}`;
  grass += " L188,138 L12,138 Z";
  // Pineapple-like leaves on the right
  const leaves = [-62, -42, -22, 0, 22, 42, 62]
    .map((a) => {
      const t = ((a - 90) * Math.PI) / 180;
      return `M148,130 L${(150 + Math.cos(t) * 24).toFixed(1)},${(130 + Math.sin(t) * 24).toFixed(1)} L152,130 Z`;
    })
    .join("");

  return (
    <Frame
      w={200}
      id="lm-durian"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={rect(0, 194, 200, 6)} />
          {[8, 40, 72, 128, 160, 192].map((x) => (
            <path key={x} d={`${rect(x - 3, 172, 6, 22)}M${x - 4},172 L${x},164 L${x + 4},172 Z`} />
          ))}
          <path d={rect(26, 160, 148, 14)} />
          <path d="M12,134 L188,134 C186,150 178,160 162,162 L38,162 C22,160 14,150 12,134 Z" />
          <path d={grass} />
          <path d="M100,40 C128,40 138,78 136,102 C134,124 120,133 100,133 C80,133 66,124 64,102 C62,78 72,40 100,40 Z" />
          <path d={spikes.join("")} />
          <path d={`${rect(96, 14, 8, 30)}M92,44 L108,44 L104,50 L96,50 Z`} />
          {[[52, 122, 9], [66, 126, 9], [60, 113, 8], [82, 127, 8], [44, 127, 7]].map(([cx, cy, r]) => (
            <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={r} />
          ))}
          <path d={leaves} />
        </>
      }
      free={<path d="M8,176 Q24,186 40,176 Q56,186 72,176 M128,176 Q144,186 160,176 Q176,186 192,176" {...line} strokeWidth={1.3} />}
    />
  );
}

/* ---------------------------------------------------- Independence Monument */

/** Multi-headed naga hood, a small flame-like fan standing on a ledge at (x, y). */
function naga(x: number, y: number, s = 1): string {
  return `M${x - 3.2 * s},${y} L${x - 3.2 * s},${y - 4 * s} C${x - 3.4 * s},${y - 8.5 * s} ${x},${y - 11 * s} ${x},${y - 11 * s} C${x},${y - 11 * s} ${x + 3.4 * s},${y - 8.5 * s} ${x + 3.2 * s},${y - 4 * s} L${x + 3.2 * s},${y} Z`;
}

/** Phnom Penh's Independence Monument: open base with pillars, five tiers lined with naga heads, lotus top and spire. */
export function IndependenceMonument({ className }: Props) {
  const holes: string[] = [
    rect(50, 120, 10, 50), // side openings and the centre passage
    rect(100, 120, 10, 50),
    rect(71, 124, 18, 46),
    rect(64, 112, 1.2, 56), // pilaster grooves
    rect(95, 112, 1.2, 56),
    rect(68, 26, 24, 1.2), // lotus rings
    rect(70, 20, 20, 1.2),
  ];
  for (let y = 180; y < 193; y += 3) holes.push(rect(60, y, 40, 1.2)); // front stairs
  for (let x = 52; x <= 104; x += 8) holes.push(rect(x, 86, 4, 6)); // carved panels on tier 1
  for (let x = 58; x <= 98; x += 8) holes.push(rect(x, 68, 3, 5)); // tier 2
  // Naga heads on every tier: corners slightly larger, smaller ones along the front.
  const nagas = [
    naga(37, 98, 1.15), naga(123, 98, 1.15), ...[56, 68, 80, 92, 104].map((x) => naga(x, 98, 0.85)),
    naga(43, 78, 1.05), naga(117, 78, 1.05), ...[62, 80, 98].map((x) => naga(x, 78, 0.8)),
    naga(49, 60, 0.95), naga(111, 60, 0.95), naga(80, 60, 0.75),
    naga(56, 45, 0.85), naga(104, 45, 0.85),
    naga(62, 32, 0.75), naga(98, 32, 0.75),
  ];
  return (
    <Frame
      w={160}
      id="lm-indep"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 160, 6)}${rect(4, 186, 152, 8)}${rect(14, 178, 132, 8)}${rect(32, 170, 96, 8)}`} />
          <path d={rect(42, 108, 76, 62)} />
          <path d={`${rect(36, 102, 88, 6)}${rect(40, 98, 80, 4)}`} />
          <path d={`${rect(46, 82, 68, 16)}${rect(42, 78, 76, 4)}`} />
          <path d={`${rect(52, 64, 56, 14)}${rect(48, 60, 64, 4)}`} />
          <path d={`${rect(58, 48, 44, 12)}${rect(55, 45, 50, 3)}`} />
          <path d={`${rect(63, 35, 34, 10)}${rect(61, 32, 38, 3)}`} />
          <path d="M66,32 C66,22 72,16 80,11 C88,16 94,22 94,32 Z" />
          <path d={rect(79.3, 1, 1.4, 11)} />
          <path d={nagas.join("")} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------- Vattanac Capital */

/** Phnom Penh's Vattanac Capital: curved slatted tower with the open block on top, and the leaning glass podium. */
export function VattanacTower({ className }: Props) {
  const holes: string[] = [];
  for (let y = 28; y <= 166; y += 4.5) holes.push(rect(121, y, 42, 1.3)); // tower slats
  holes.push("M112,12 L126,9 L132,28 L118,31 Z"); // opening in the top block
  // Podium glass: floor lines and mullions inside the leaning wedge
  for (let y = 78; y <= 144; y += 8) {
    const xl = 14 + (y - 58) * 0.108 + 3;
    holes.push(rect(xl, y, 108 - xl, 1.3));
  }
  for (let x = 30; x <= 104; x += 11) {
    const yt = 56 + (x - 22) * 0.444 + 4;
    holes.push(rect(x, yt, 1, 146 - yt));
  }
  return (
    <Frame
      w={200}
      id="lm-vattanac"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 200, 6)}${rect(0, 188, 200, 6)}`} />
          <path d="M14,58 L22,56 L112,96 L112,150 L40,150 C30,150 24,142 22,132 Z" />
          <path d={rect(40, 150, 74, 6)} />
          <path d="M118,172 L118,40 C118,30 124,22 134,20 L150,18 C160,22 166,34 166,50 L166,172 Z" />
          <path d="M104,6 L130,0 L140,34 L114,40 Z" />
        </>
      }
      free={
        <>
          <path d="M20,162 Q60,148 100,162 Q140,148 180,162" {...line} strokeWidth={2} />
          {[30, 178, 190].map((x) => (
            <g key={x}>
              <path d={rect(x, 168, 1.6, 22)} />
              <circle cx={x + 0.8} cy={167} r={2.4} />
            </g>
          ))}
          <circle cx={62} cy={186} r={6} />
          <circle cx={152} cy={187} r={5} />
        </>
      }
    />
  );
}

/* ------------------------------------------------- standing statue (hook) */

/** Standing guardian statue holding a hook staff and a conch, with a sash, on a square pedestal with offerings. */
export function HookStatue({ className }: Props) {
  const holes: string[] = [
    rect(42, 150, 36, 1.4), rect(42, 176, 36, 1.4), rect(42, 150, 1.4, 27), rect(76.6, 150, 1.4, 27), // pedestal panel
    rect(52, 124, 6, 1.3), rect(62, 124, 6, 1.3), // ankle bands
    "M52,62 L55,61 L71,84 L68,85 Z", // diagonal sash across the chest
    rect(50, 92, 20, 1.2), // belt
  ];
  return (
    <Frame
      w={120}
      id="lm-hook"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 120, 6)}${rect(22, 186, 76, 8)}${rect(34, 142, 52, 44)}${rect(28, 136, 64, 7)}${rect(32, 132, 56, 4)}`} />
          <path d={`${rect(52, 100, 6, 32)}${rect(62, 100, 6, 32)}${rect(50, 129, 9, 3)}${rect(61, 129, 9, 3)}`} />
          <path d="M48,84 L72,84 L70,104 L50,104 Z" />
          <path d="M50,72 C44,90 44,110 46,128 L50,128 C50,110 52,92 54,80 Z" />
          <path d="M50,60 C48,72 50,82 50,86 L70,86 C70,82 72,72 70,60 C64,56 56,56 50,60 Z" />
          <path d={rect(57, 50, 6, 8)} />
          <ellipse cx={60} cy={44} rx={7} ry={8} />
          <path d="M53,38 L67,38 L65,32 L55,32 Z" />
          <circle cx={60} cy={30} r={2.4} />
          {/* offerings at the foot of the pedestal */}
          <path d={`M40,186 L48,186 L47,178 L41,178 Z${rect(39, 176, 10, 2)}M72,186 L80,186 L79,178 L73,178 Z${rect(71, 176, 10, 2)}`} />
          <path d="M60,186 L54,180 L58,181 L60,176 L62,181 L66,180 Z" />
        </>
      }
      free={
        <>
          <path d="M51,62 L40,66 L40,46" {...line} strokeWidth={5} />
          <path d="M69,62 L82,64 L82,44" {...line} strokeWidth={5} />
          <path d="M40,60 L40,16" {...line} strokeWidth={2.6} />
          <path d="M40,18 C40,8 30,6 28,14 C27,20 34,22 36,18" {...line} strokeWidth={2.4} />
          <path d="M78,44 C80,36 90,34 92,40 C94,46 86,48 84,46 C82,50 78,48 78,44 Z" />
          <circle cx={40} cy={46} r={2.6} />
          <circle cx={82} cy={44} r={2.6} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------- farming couple */

/** Farmer couple statue: woman with a woven vest carrying a lidded basket, man in a krama scarf holding a stick. */
export function FarmerCouple({ className }: Props) {
  const holes: string[] = [
    rect(54, 52, 1.2, 50), rect(70, 52, 1.2, 50), // woman's vest edges
    rect(52, 150, 1, 18), rect(70, 150, 1, 18), // trouser folds
    rect(31, 128, 18, 1), rect(31, 133, 18, 1), // basket weave
    rect(106, 60, 10, 1.2), rect(88, 100, 10, 1.2), rect(108, 100, 10, 1.2), // shirt pockets
    rect(92, 150, 1, 18), rect(112, 150, 1, 18),
  ];
  for (let y = 56; y <= 98; y += 3) for (let x = 46; x <= 52; x += 3) holes.push(rect(x, y, 1, 1)); // woven vest texture
  for (let y = 56; y <= 98; y += 3) for (let x = 73; x <= 79; x += 3) holes.push(rect(x, y, 1, 1));
  for (const y of [60, 72, 84, 96, 108]) holes.push(rect(101.2, y, 1.6, 1.6)); // shirt buttons
  return (
    <Frame
      w={160}
      id="lm-couple"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 160, 6)}${rect(20, 186, 124, 8)}`} />
          {/* woman */}
          <ellipse cx={62} cy={34} rx={8} ry={9} />
          <circle cx={62} cy={24.5} r={4} />
          <path d={rect(59, 42, 6, 7)} />
          <path d="M50,48 C46,50 44,56 44,64 L42,132 L82,132 L80,64 C80,56 78,50 74,48 Z" />
          <path d="M46,132 L78,132 C80,150 78,168 74,182 L66,182 L62,150 L58,182 L50,182 C46,168 44,150 46,132 Z" />
          <path d={`${rect(48, 182, 10, 4)}${rect(66, 182, 10, 4)}`} />
          <path d={`M28,124 L52,124 L50,138 C48,142 32,142 30,138 Z${rect(30, 120, 20, 4)}`} />
          {/* man */}
          <ellipse cx={102} cy={28} rx={8.5} ry={9.5} />
          <path d={rect(94, 17, 16, 5)} />
          <path d={rect(99, 37, 6, 7)} />
          <path d="M86,46 C82,50 82,58 82,64 L82,132 L122,132 L122,64 C122,58 122,50 118,46 Z" />
          <path d="M88,44 C94,50 110,50 116,44 L118,48 C110,56 94,56 86,48 Z M112,48 L118,70 L113,70 L108,50 Z" />
          <path d="M86,132 L118,132 C122,150 120,168 116,182 L106,182 L102,150 L98,182 L88,182 C84,168 84,150 86,132 Z" />
          <path d={`${rect(88, 182, 10, 4)}${rect(106, 182, 10, 4)}`} />
        </>
      }
      free={
        <>
          <path d="M47,54 C42,80 40,100 40,118" {...line} strokeWidth={5} />
          <path d="M32,122 C34,110 46,110 48,122" {...line} strokeWidth={1.6} />
          <path d="M86,52 C80,64 80,76 84,84" {...line} strokeWidth={5} />
          <path d="M84,88 C80,70 78,50 72,32" {...line} strokeWidth={2.4} />
          <path d="M120,54 C124,80 124,100 124,118" {...line} strokeWidth={5} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------------ two banteng */

/** Two wild banteng statue: one standing with looping horns, one lying in front, on a round pedestal with a plaque. */
export function BantengStatue({ className }: Props) {
  const lying = "M70,142 C70,122 90,112 120,112 C140,112 150,116 156,124 L160,142 Z";
  const holes: string[] = [
    rect(28, 154, 150, 1.4), // pedestal moulding
    rect(92, 164, 60, 1.2), rect(92, 186, 60, 1.2), rect(92, 164, 1.2, 23), rect(150.8, 164, 1.2, 23), // plaque
    rect(98, 170, 48, 1), rect(98, 175, 40, 1), rect(98, 180, 44, 1),
    rect(55, 130, 8, 1.2), rect(66, 130, 6, 1.2), rect(136, 128, 7, 1.2), rect(146, 128, 6, 1.2), // pale lower legs
  ];
  return (
    <Frame
      w={200}
      id="lm-banteng"
      holes={holes}
      // A thin gap around the lying banteng so the two bodies read as separate.
      maskExtra={<path d={lying} fill="black" stroke="black" strokeWidth={3} />}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 200, 6)}${rect(28, 150, 150, 44)}${rect(22, 144, 162, 8)}`} />
          <path d="M44,80 C52,66 84,62 112,64 C126,60 140,56 150,66 C156,80 152,100 144,104 L60,106 C48,104 42,92 44,80 Z" />
          <path d={`M52,96 L64,96 L62,144 L55,144 Z${rect(66, 98, 6, 46)}${rect(136, 100, 7, 44)}${rect(146, 100, 6, 44)}`} />
          <path d="M146,70 C156,66 164,66 168,72 L174,96 C175,102 170,106 165,104 L156,86 Z" />
          <path d="M156,72 L146,66 L152,76 Z M170,72 L180,68 L174,78 Z" />
        </>
      }
      free={
        <>
          <path d="M158,70 C150,58 132,52 128,62 C126,70 138,72 144,66" {...line} strokeWidth={3.4} />
          <path d="M166,68 C176,56 196,56 196,66 C196,74 184,74 182,66" {...line} strokeWidth={3.4} />
          <path d="M46,82 C38,92 36,112 44,128 C46,132 42,136 40,132" {...line} strokeWidth={2.4} />
          {/* lying banteng in front */}
          <path d={lying} />
          <path d="M150,104 C158,100 166,102 166,108 L168,128 C168,134 160,136 158,130 L152,116 Z" />
          <path d={rect(140, 136, 28, 6)} />
          <path d="M152,104 C146,94 152,86 160,90" {...line} strokeWidth={2.8} />
          <path d="M164,102 C170,92 182,92 182,104 C182,108 178,110 176,106" {...line} strokeWidth={2.8} />
          <path d="M72,138 C60,142 58,130 66,126" {...line} strokeWidth={2} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------------ royal couple */

/** Royal couple statue: king with a tall tiered crown and upswept shoulder pieces, queen with a pointed crown holding a vessel. */
export function RoyalCouple({ className }: Props) {
  const holes: string[] = [
    rect(40, 100, 20, 1.4), // king's belt
    rect(43, 168, 6, 1.2), rect(53, 168, 6, 1.2), // ankle rings
    rect(81, 170, 9, 1.2), rect(95, 170, 9, 1.2),
    rect(91.4, 100, 1.2, 72), // skirt front fold
    "M84,60 L86,58 L102,94 L100,96 Z", // queen's sash
    rect(42, 30, 16, 1), rect(44, 24, 12, 1), // crown tiers
  ];
  for (let y = 132; y <= 162; y += 4) holes.push(rect(43.5, y, 1.4, 1.4), rect(46, y + 2, 1.4, 1.4), rect(53.5, y, 1.4, 1.4), rect(56, y + 2, 1.4, 1.4)); // patterned shins
  for (let y = 108; y <= 164; y += 7) for (let x = 82 + ((y / 7) % 2) * 3; x <= 104; x += 6) holes.push(rect(x, y, 1.3, 1.3)); // skirt pattern
  return (
    <Frame
      w={140}
      id="lm-royal"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 140, 6)}${rect(12, 184, 116, 10)}${rect(8, 180, 124, 5)}`} />
          {/* king */}
          <path d="M42,40 L58,40 L56,34 L44,34 Z M44,34 L56,34 L54,28 L46,28 Z M46,28 L54,28 L52,22 L48,22 Z M48,22 L52,22 L50.6,6 L49.4,6 Z" />
          <ellipse cx={50} cy={46} rx={7} ry={8} />
          <path d={rect(47, 53, 6, 6)} />
          <path d="M38,58 L30,48 L36,62 Z M62,58 L70,48 L64,62 Z" />
          <path d="M38,58 L62,58 L60,100 L40,100 Z" />
          <path d="M40,100 L60,100 L58,124 L50,118 L42,124 Z" />
          <path d={`${rect(42, 122, 6, 54)}${rect(52, 122, 6, 54)}${rect(40, 176, 9, 4)}${rect(51, 176, 9, 4)}`} />
          {/* queen */}
          <path d="M83,42 L101,42 L99,32 L97,36 L95,24 L93,32 L92,18 L91,32 L89,24 L87,36 L85,32 Z" />
          <ellipse cx={92} cy={49} rx={7} ry={8} />
          <path d={rect(89, 56, 6, 5)} />
          <path d="M82,60 L102,60 L104,98 L80,98 Z" />
          <path d="M80,98 L104,98 L110,176 L76,176 Z" />
          <path d={`${rect(79, 176, 10, 4)}${rect(95, 176, 10, 4)}`} />
          <path d="M88,74 L100,74 L99,86 C98,90 90,90 89,86 Z" />
          <circle cx={94} cy={72} r={1.8} />
        </>
      }
      free={
        <>
          <path d="M39,62 L36,84 L49,90" {...line} strokeWidth={5} />
          <path d="M61,62 L66,84 L55,92" {...line} strokeWidth={5} />
          <path d="M82,64 L80,80 L89,84" {...line} strokeWidth={4.6} />
          <path d="M102,64 L106,78 L99,84" {...line} strokeWidth={4.6} />
          <path d="M85,46 C80,60 80,80 82,96" {...line} strokeWidth={1.4} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------- mounted archer */

/** Mounted archer statue: rider in a brimmed hat drawing a bow on a horse, on a rock and lotus pedestal between two brick pillars. */
export function HorseArcher({ className }: Props) {
  const holes: string[] = [];
  for (let y = 60; y <= 186; y += 6) {
    const off = (y / 6) % 2 ? 0 : 4.5;
    for (const px of [14, 168]) for (let x = px + off; x < px + 16; x += 9) holes.push(rect(x, y, 6, 1.1)); // brick courses
  }
  for (let x = 34; x <= 164; x += 8) holes.push(`M${x},190 C${x},182 ${x + 6},182 ${x + 6},190 Z`); // lotus petals on the pedestal
  holes.push(rect(30, 180, 140, 1.2));
  holes.push(rect(92, 104, 22, 1.2), rect(92, 104, 1.2, 18)); // saddle cloth edge
  return (
    <Frame
      w={200}
      id="lm-archer"
      holes={holes}
      className={className}
      masked={
        <>
          {/* roof beam, pillars with stepped capitals */}
          <path d={`${rect(0, 20, 200, 8)}${rect(4, 28, 192, 10)}`} />
          <path d={`${rect(8, 38, 30, 9)}${rect(11, 47, 24, 6)}${rect(14, 53, 18, 139)}`} />
          <path d={`${rect(162, 38, 30, 9)}${rect(165, 47, 24, 6)}${rect(168, 53, 18, 139)}`} />
          {/* pedestal and rock */}
          <path d={`${rect(0, 194, 200, 6)}${rect(28, 176, 144, 18)}`} />
          <path d="M50,176 C58,166 108,160 130,165 C140,167 148,171 152,176 Z" />
          {/* horse: body, neck and head, ear, mane */}
          <path d="M62,118 C66,104 96,100 120,103 C132,104 138,110 140,118 C140,128 132,134 120,134 L74,134 C66,134 60,128 62,118 Z" />
          <path d="M126,110 C132,96 140,84 146,76 C150,71 157,71 161,74 L171,82 C173,86 169,91 164,89 L157,87 C152,96 146,106 140,118 Z" />
          <path d="M148,74 L149,65 L153,73 Z M138,84 C134,90 130,98 128,106 L132,104 C134,96 137,90 141,86 Z" />
        </>
      }
      free={
        <>
          {/* horse legs (front one lifted) and tail */}
          <path d="M132,128 L146,144 L150,160" {...line} strokeWidth={6} />
          <path d="M126,130 L124,174" {...line} strokeWidth={6} />
          <path d="M72,128 L64,152 L60,174" {...line} strokeWidth={6.5} />
          <path d="M82,130 L84,154 L80,174" {...line} strokeWidth={6} />
          <path d="M62,116 C50,118 44,130 42,152 C46,146 50,138 54,134 C52,142 52,150 56,158 C58,142 60,128 64,122 Z" />
          {/* rider: leg to the stirrup, torso, head, brimmed hat with plume */}
          <path d="M92,104 L110,104 L112,122 L118,140 L112,143 L104,125 L94,118 Z" />
          <path d="M94,104 L110,104 L107,78 L94,80 Z" />
          <circle cx={101} cy={71} r={6} />
          <ellipse cx={101} cy={65} rx={10} ry={2.4} />
          <path d="M95,65 C95,57 107,57 107,65 Z M100.4,58 L101.4,46 L102.6,58 Z" />
          {/* quiver on the back and sword at the side */}
          <path d="M90,86 L96,84 L88,60 L82,62 Z" />
          <path d="M84,60 L80,52 M86,59 L84,50 M88,58 L88,50" {...line} strokeWidth={1.2} />
          <path d="M112,110 L120,136" {...line} strokeWidth={2.4} />
          {/* drawing the bow */}
          <path d="M106,82 L128,68" {...line} strokeWidth={4.4} />
          <path d="M98,84 L88,70 L96,66" {...line} strokeWidth={4.4} />
          <path d="M126,42 C140,56 140,84 128,98" {...line} strokeWidth={2.2} />
          <path d="M126,42 L96,66 L128,98" {...line} strokeWidth={0.8} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------- elephant & tigers */

/** Elephant with raised trunk and tusks, one tiger on its back and one tiger under its lifted foot, on a rocky base. */
export function ElephantTigers({ className }: Props) {
  const tigerTop = "M70,60 C76,50 100,48 116,52 C124,54 128,58 128,64 L120,72 L80,74 C72,72 68,66 70,60 Z";
  const tigerHead = "M118,50 C124,41 136,41 140,49 C142,56 138,62 132,62 L122,60 Z";
  const tigerLow = "M144,178 C144,165 158,157 174,157 C186,157 194,165 192,178 Z";
  const holes: string[] = [
    "M158,82 C152,94 154,112 162,118 L164,116 C156,110 155,95 160,83 Z", // ear edge
    rect(176, 84, 2.4, 2.4), // eye
    rect(140, 182, 3, 1.4), rect(146, 182, 3, 1.4), rect(56, 180, 3, 1.4), rect(62, 180, 3, 1.4), // toenails
  ];
  for (const [x, y] of [[30, 190], [52, 186], [84, 190], [118, 187], [160, 191], [192, 188]]) holes.push(`M${x},${y} l6,-2 l4,3 l-5,2 Z`); // rock texture
  const tigerHoles: string[] = [];
  for (let x = 80; x <= 118; x += 6) tigerHoles.push(`M${x},53 L${x + 2},53 L${x - 1},72 L${x - 3},72 Z`); // stripes on the upper tiger
  for (let x = 152; x <= 186; x += 6) tigerHoles.push(`M${x},160 L${x + 2},160 L${x - 1},176 L${x - 3},176 Z`); // stripes on the lower tiger
  tigerHoles.push("M131,56 L140,53 L139,57 Z"); // open mouth
  return (
    <Frame
      w={220}
      id="lm-elephant"
      holes={holes}
      // Thin gaps so both tigers read separately from the elephant and the rock.
      maskExtra={<path d={`${tigerTop}${tigerHead}${tigerLow}`} fill="black" stroke="black" strokeWidth={3} />}
      className={className}
      masked={
        <>
          <path d="M10,200 L10,184 C30,178 60,180 90,178 C120,176 160,178 200,180 L210,184 L210,200 Z" />
          <path d={rect(18, 176, 184, 6)} />
          {/* body, head, trunk, tusk */}
          <path d="M40,104 C44,80 80,70 120,72 C150,72 166,84 170,100 L172,126 C168,140 150,146 130,146 L70,146 C52,146 38,132 40,104 Z" />
          <path d="M150,74 C168,64 188,70 192,88 C194,98 190,108 184,112 L170,118 Z" />
          <path d="M182,100 C192,90 194,78 192,64 C191,54 196,46 206,48 L206,54 C200,54 198,58 199,64 C202,80 198,96 188,108 Z" />
          {/* legs: front one lifted onto the lower tiger */}
          <path d={`${rect(54, 136, 15, 46)}${rect(78, 140, 14, 42)}${rect(138, 140, 14, 42)}`} />
          <path d="M156,130 L172,148 L176,162 L166,164 L160,152 L148,142 Z" />
        </>
      }
      free={
        <>
          <path d="M180,108 C190,114 202,114 212,110 C204,118 190,121 180,114 Z" />
          <path d="M42,100 C30,108 30,124 34,134" {...line} strokeWidth={3} />
          <path d="M70,62 C60,60 58,72 64,78" {...line} strokeWidth={2.4} />
          <path d="M146,166 L140,156 M160,160 L156,150 M176,158 L178,148" {...line} strokeWidth={3} />
        </>
      }
      top={{
        holes: tigerHoles,
        content: (
          <>
            <path d={tigerTop} />
            <path d={tigerHead} />
            <path d="M122,44 L124,38 L127,44 Z M133,42 L136,37 L137,44 Z" />
            <path d="M120,62 L126,74 L122,76 L116,66 Z M76,68 L72,90 L66,92 L66,86 L70,70 Z" />
            <path d={tigerLow} />
            <circle cx={196} cy={168} r={7} />
          </>
        ),
      }}
    />
  );
}

/* --------------------------------------------------- woman with water jars */

/** Woman carrying a water jar on her head and a pot at her hip, on an octagonal brick pedestal. */
export function WaterCarrier({ className }: Props) {
  const holes: string[] = [
    "M44,64 L46,62 L62,96 L60,98 Z", // shoulder sash
    rect(40, 158, 20, 1.2), // sarong hem
    rect(46, 132, 1, 24), rect(54, 132, 1, 24), // sarong folds
    rect(40, 30, 22, 1.2), rect(40, 22, 22, 1.2), // bands on the jar
    rect(64, 102, 14, 1.2), // band on the pot
    rect(8, 176, 84, 1.2),
  ];
  for (let y = 180; y <= 190; y += 5) for (let x = 14 + ((y / 5) % 2) * 4; x < 86; x += 8) holes.push(rect(x, y, 6, 1)); // brick courses
  return (
    <Frame
      w={100}
      id="lm-water"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 100, 6)}${rect(12, 176, 76, 18)}`} />
          <path d="M14,168 L86,168 L92,176 L8,176 Z" />
          <path d={`${rect(42, 162, 7, 6)}${rect(51, 162, 7, 6)}`} />
          <path d="M38,112 L62,112 L60,164 L40,164 Z" />
          <path d="M38,64 C36,80 36,100 36,128 L64,128 L64,64 C58,60 44,60 38,64 Z" />
          <path d={rect(47, 52, 6, 8)} />
          <ellipse cx={50} cy={46} rx={6.5} ry={7.5} />
          <ellipse cx={50} cy={38.5} rx={4.5} ry={3} />
          {/* jar balanced on the head */}
          <path d="M38,36 C37,26 42,14 52,12 C61,10 66,18 64,28 L62,34 Z" />
          {/* pot at the hip */}
          <path d={`M60,92 C70,88 80,94 80,104 C80,114 70,118 62,114 C58,112 58,96 60,92 Z${rect(62, 87, 8, 5)}`} />
        </>
      }
      free={
        <>
          <path d="M40,64 C32,54 32,40 40,31" {...line} strokeWidth={4.5} />
          <path d="M60,66 L66,90 L61,100" {...line} strokeWidth={4.5} />
        </>
      }
    />
  );
}

/* ------------------------------------------------ garuda and naga monument */

/** Fan of a naga hood standing at the side of the monument; d = 1 faces right, -1 faces left. */
function nagaHood(cx: number, d: number) {
  const p = (x: number, y: number) => `${cx + x * d},${y}`;
  return {
    shape: `M${p(16, 170)} C${p(20, 152)} ${p(14, 134)} ${p(2, 126)} C${p(-8, 134)} ${p(-14, 150)} ${p(-14, 170)} Z`,
    spikes: [0, 1, 2, 3].map((k) => `M${p(6 + k * 3.4, 130 + k * 9)} L${p(12 + k * 3.4, 126 + k * 9)} L${p(9 + k * 3.4, 134 + k * 9)} Z`).join(""),
    holes: [
      ...[-8, -3, 2, 7].map((k) => `M${p(k * 0.4, 166)} L${p(k, 138)} L${p(k + 1.2, 138)} L${p(k * 0.4 + 1.2, 166)} Z`),
      `M${p(10, 150)} m-1.6,0 a1.6,1.6 0 1,0 3.2,0 a1.6,1.6 0 1,0 -3.2,0 Z`, // eye
      `M${p(8, 160)} L${p(14, 158)} L${p(13, 160)} Z`, // mouth
    ],
  };
}

/** Roundabout monument: Garuda holding up a sign under a sun fan, two nagas twisted in a figure eight
 * around a globe, naga hoods at the sides, a Kala face pediment, all on a railed pavilion. */
export function GarudaNagaMonument({ className }: Props) {
  const left = nagaHood(22, -1);
  const right = nagaHood(118, 1);
  const snakeA = "M52,52 C48,60 58,68 57,78 C48,90 46,106 70,116 C92,124 90,140 70,141";
  const snakeB = "M88,52 C92,60 82,68 83,78 C92,90 94,106 70,116 C48,124 50,140 70,141";
  const tails = "M46,146 C34,136 32,116 38,100 C40,92 38,86 33,84 M94,146 C106,136 108,116 102,100 C100,92 102,86 107,84";
  const pediment = "M42,170 C42,151 55,142 70,142 C85,142 98,151 98,170 Z";
  const holes: string[] = [
    rect(45, 23, 50, 1), rect(45, 31, 50, 1), // sign border
    rect(49, 26, 5, 3), rect(56, 26, 3, 3), rect(61, 26, 6, 3), rect(69, 26, 4, 3), rect(75, 26, 6, 3), rect(83, 26, 4, 3), rect(89, 26, 3, 3), // lettering
    "M66,99 C64,94 68,90 72,92 C74,96 70,100 66,99 Z M74,103 C76,100 79,102 78,105 Z", // land on the globe
    "M64,52 L76,52 L75,53 L65,53 Z M66,58 L74,58 L73.5,59 L66.5,59 Z", // chest bands
    ...left.holes,
    ...right.holes,
    rect(4, 173.5, 132, 1),
  ];
  for (let a = 195; a <= 345; a += 15) {
    const r = (deg: number, rad: number) => `${70 + rad * Math.cos((deg * Math.PI) / 180)},${20 + rad * Math.sin((deg * Math.PI) / 180)}`;
    holes.push(`M${r(a - 1.5, 5)} L${r(a - 2.5, 17)} L${r(a + 2.5, 17)} L${r(a + 1.5, 5)} Z`); // fan rays
  }
  for (let i = 0; i < 5; i++) holes.push(rect(11 + i * 24.4, 177, 20, 11)); // pavilion openings
  for (const y of [46, 50, 54]) holes.push(`M36,${y - 2} L60,${y + 4} L60,${y + 5} L36,${y - 1} Z`, `M104,${y - 2} L80,${y + 4} L80,${y + 5} L104,${y - 1} Z`); // wing feathers
  const faceHoles = [
    "M46,170 C46,153 58,145 70,145 C82,145 94,153 94,170 L92,170 C92,155 81,147 70,147 C59,147 48,155 48,170 Z", // arch border
    "M61,157 m-2.6,0 a2.6,2.6 0 1,0 5.2,0 a2.6,2.6 0 1,0 -5.2,0 Z M79,157 m-2.6,0 a2.6,2.6 0 1,0 5.2,0 a2.6,2.6 0 1,0 -5.2,0 Z", // eyes
    "M68,158 L72,158 L71,162 L69,162 Z", // nose
    rect(62, 164, 16, 1.4), rect(64, 166.5, 2, 2), rect(68, 166.5, 2, 2), rect(72, 166.5, 2, 2), rect(76, 166.5, 2, 2), // mouth and teeth
    rect(52, 164, 6, 1.2), rect(82, 164, 6, 1.2), // hands
  ];
  return (
    <Frame
      w={140}
      id="lm-garuda"
      holes={holes}
      // Scale texture along both serpents, and a gap so the pediment stands in front of the coil.
      maskExtra={
        <>
          <path d={`${snakeA}${snakeB}`} fill="none" stroke="black" strokeWidth={1} strokeDasharray="1.6 2.4" />
          <path d={pediment} fill="black" stroke="black" strokeWidth={3} />
        </>
      }
      className={className}
      masked={
        <>
          {/* pavilion */}
          <path d={`${rect(0, 194, 140, 6)}${rect(2, 170, 136, 5)}${rect(6, 175, 128, 15)}${rect(4, 190, 132, 4)}`} />
          {/* side hoods and rising tails */}
          <path d={`${left.shape}${right.shape}${left.spikes}${right.spikes}`} />
          <path d={tails} {...line} strokeWidth={5} />
          {/* coil and the twisted serpents around the globe */}
          <ellipse cx={70} cy={143} rx={30} ry={5.5} />
          <path d={`${snakeA}${snakeB}`} {...line} strokeWidth={6.5} />
          <circle cx={70} cy={97} r={11} />
          <path d={rect(69, 80, 2, 6)} />
          {/* Garuda: wings, body, pointed apron, squatting legs, arms holding the sign */}
          <path d="M64,50 C52,43 40,41 30,42 L34,47 L32,50 L38,54 L36,57 L44,60 C54,60 60,58 64,56 Z" />
          <path d="M76,50 C88,43 100,41 110,42 L106,47 L108,50 L102,54 L104,57 L96,60 C86,60 80,58 76,56 Z" />
          <path d="M64,48 L76,48 L75,66 L65,66 Z M63,63 L77,63 L72,78 L70,82 L68,78 Z" />
          <circle cx={70} cy={43} r={4.5} />
          <path d="M66.5,40 L70,32 L73.5,40 Z" />
          {/* sign and sun fan */}
          <path d={rect(42, 20, 56, 14)} />
          <path d="M50,20 A20,20 0 0,1 90,20 Z" />
        </>
      }
      free={
        <>
          <path d="M65,64 L56,70 L60,79 M75,64 L84,70 L80,79" {...line} strokeWidth={4} />
          <path d="M64,50 L56,44 L55,34 M76,50 L84,44 L85,34" {...line} strokeWidth={3.4} />
          {Array.from({ length: 11 }, (_, k) => {
            const a = ((180 + k * 18) * Math.PI) / 180;
            return <circle key={k} cx={70 + 20 * Math.cos(a)} cy={20 + 20 * Math.sin(a)} r={2.2} />;
          })}
        </>
      }
      top={{ holes: faceHoles, content: <path d={pediment} /> }}
    />
  );
}

/* ------------------------------------------------------- shared small helpers */

const polar = (cx: number, cy: number, deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
};
const circleHole = (cx: number, cy: number, r: number) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0 Z`;

/* -------------------------------------------------- Banteay Meanchey: Lokeshvara */

/** Many-armed Lokeshvara with a tower of stacked faces; the arms fan out like wings. */
export function LokeshvaraStatue({ className }: Props) {
  const arms: string[] = [];
  for (let a = 140; a <= 252; a += 8) arms.push(`M${polar(47, 84, a, 9)} L${polar(47, 84, a, 36)}`);
  for (let a = 288; a <= 400; a += 8) arms.push(`M${polar(73, 84, a, 9)} L${polar(73, 84, a, 36)}`);
  const hands = [
    ...Array.from({ length: 15 }, (_, k) => polar(47, 84, 140 + k * 8, 37)),
    ...Array.from({ length: 15 }, (_, k) => polar(73, 84, 288 + k * 8, 37)),
  ];
  const holes = [
    "M48,72 L60,88 L59,89.5 L47,73.5 Z M72,72 L60,88 L61,89.5 L73,73.5 Z", // crossed sash
    rect(45, 100, 30, 1.2), // belt
    "M59,106 L61,106 L60.6,128 L59.4,128 Z", // front pleat
    rect(56, 56, 3, 1), rect(61, 56, 3, 1), "M56,61 C58,63 62,63 64,61 L64,61.8 C62,63.8 58,63.8 56,61.8 Z", // face
    rect(55, 47, 2.4, 1), rect(63, 47, 2.4, 1), rect(57, 39, 2, 1), rect(61, 39, 2, 1), rect(58, 31.5, 1.6, 1), rect(60.4, 31.5, 1.6, 1), // faces on the tower
    rect(52, 51.5, 16, 1), rect(54, 43.5, 12, 1), rect(56, 35.5, 8, 1), // tier lines
    rect(34, 189, 52, 1),
  ];
  return (
    <Frame
      w={120}
      id="lm-lokeshvara"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(20, 194, 80, 6)}${rect(30, 186, 60, 8)}`} />
          <path d={`${rect(48, 126, 10, 60)}${rect(62, 126, 10, 60)}`} />
          <path d="M38,108 L46,108 L46,186 L36,186 Z M82,108 L74,108 L74,186 L84,186 Z" />
          <path d="M44,104 L76,104 L74,130 L46,130 Z" />
          <path d="M46,70 C46,66 74,66 74,70 L76,104 L44,104 Z" />
          <path d={rect(57, 63, 6, 5)} />
          <ellipse cx={60} cy={58} rx={7} ry={8} />
          <path d={`${rect(52, 44, 16, 8)}${rect(54, 36, 12, 8)}${rect(56, 28, 8, 8)}${rect(57.5, 22, 5, 6)}`} />
          <path d="M58,22 L60,15 L62,22 Z" />
        </>
      }
      free={
        <>
          <path d={arms.join("")} {...line} strokeWidth={2.4} />
          {hands.map((p) => {
            const [x, y] = p.split(",").map(Number);
            return <circle key={p} cx={x} cy={y} r={1.7} />;
          })}
          <path d="M44,72 C40,78 40,88 44,94 M76,72 C80,78 80,88 76,94" {...line} strokeWidth={5} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------------- Pursat: urn */

/** Carved urn on a lotus bowl, standing on a tiered round pedestal. */
export function PursatUrn({ className }: Props) {
  const holes = [
    rect(8, 187, 144, 1.2), rect(26, 176, 108, 1), rect(44, 166, 72, 1), rect(54, 157.5, 52, 1), // tier lines
    rect(52, 92, 56, 1.4), rect(50, 118, 60, 1.4), rect(57, 131, 46, 1.2), rect(66, 78, 28, 1.2), // bands on the urn
    rect(73, 67, 14, 1),
  ];
  for (let x = 56; x <= 100; x += 8) holes.push(`M${x},105 l4,-6 l4,6 l-4,6 Z`); // carved diamonds
  for (let x = 60; x <= 98; x += 6) holes.push(`M${x},140 C${x + 1},146 ${x + 4},146 ${x + 5},140 L${x + 4},140 C${x + 3.5},144 ${x + 1.5},144 ${x + 1},140 Z`); // lotus petals
  for (let x = 12; x <= 146; x += 6) holes.push(rect(x, 190, 3, 1)); // carved frieze
  return (
    <Frame
      w={160}
      id="lm-urn"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 160, 6)}${rect(4, 182, 152, 12)}`} />
          <path d="M14,182 L26,172 L134,172 L146,182 Z M34,172 L42,162 L118,162 L126,172 Z M48,162 L52,154 L108,154 L112,162 Z" />
          <path d="M70,154 L72,146 L88,146 L90,154 Z" />
          <path d="M54,139 C56,150 104,150 106,139 Z" />
          <path d="M58,140 C48,126 46,100 54,84 C58,78 64,74 72,72 L88,72 C96,74 102,78 106,84 C114,100 112,126 102,140 Z" />
          <path d={rect(72, 64, 16, 9)} />
          <ellipse cx={80} cy={64} rx={10} ry={3} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------ Svay Rieng: spire */

/** Spiral spire rising from a round bulb between two flame-shaped hoods, on a welcome plinth. */
export function SvayRiengSpire({ className }: Props) {
  const holes = [
    rect(40, 156, 70, 1), rect(40, 182, 70, 1), // sign border
    rect(46, 162, 8, 2.4), rect(57, 162, 12, 2.4), rect(72, 162, 6, 2.4), rect(81, 162, 10, 2.4), rect(94, 162, 10, 2.4), // lettering
    rect(44, 172, 62, 1.6),
    "M44,142 C38,128 40,112 49,103 L50,105 C42,113 41,128 46,142 Z", // inner edge of the left hood
    "M106,142 C112,128 110,112 101,103 L100,105 C108,113 109,128 104,142 Z",
    rect(6, 180, 26, 1), rect(118, 180, 26, 1),
  ];
  for (const y of [132, 120, 108, 96, 85, 75, 66]) {
    const hw = 1.5 + (13 * (y - 58)) / 80;
    holes.push(`M${75 - hw},${y} L${75 + hw},${y - 5} L${75 + hw},${y - 3.6} L${75 - hw},${y + 1.4} Z`); // spiral grooves
  }
  return (
    <Frame
      w={150}
      id="lm-svayrieng"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(0, 194, 150, 6)}${rect(2, 176, 32, 18)}${rect(116, 176, 32, 18)}${rect(30, 146, 90, 5)}${rect(34, 150, 82, 44)}`} />
          <path d="M40,146 C44,138 60,136 75,136 C90,136 106,138 110,146 Z" />
          <path d="M42,146 C32,128 36,106 50,96 C60,110 62,128 58,146 Z M108,146 C118,128 114,106 100,96 C90,110 88,128 92,146 Z" />
          <circle cx={75} cy={126} r={16} />
          <path d="M61,140 C61,110 69,80 73,58 L77,58 C81,80 89,110 89,140 Z" />
          <ellipse cx={75} cy={56} rx={5} ry={2.2} />
          <ellipse cx={75} cy={50} rx={4} ry={2} />
          <ellipse cx={75} cy={45} rx={3} ry={1.8} />
          <path d="M73.6,44 L75,10 L76.4,44 Z" />
        </>
      }
    />
  );
}

/* ---------------------------------------------------- Kratie: welcome Garuda */

/** Garuda holding the town sign above its head, standing on two naga heads on a stone pedestal. */
export function KratieGaruda({ className }: Props) {
  const holes = [
    rect(17, 27, 76, 1), rect(17, 39, 76, 1), // sign border
    rect(22, 31, 9, 4), rect(33, 31, 7, 4), rect(42, 31, 10, 4), rect(58, 31, 9, 4), rect(69, 31, 8, 4), rect(79, 31, 9, 4), // lettering
    "M47,72 L55,84 L54,85.5 L46,73.5 Z M63,72 L55,84 L56,85.5 L64,73.5 Z", // crossed straps
    rect(45, 94, 20, 1.2),
    "M54,98 L56,98 L55.6,116 L54.4,116 Z", // apron
    rect(52, 61, 2, 1.4), rect(56, 61, 2, 1.4), // eyes
    rect(40, 162, 30, 2), rect(38, 170, 34, 2), // pedestal lettering
    circleHole(40, 125, 1), circleHole(70, 125, 1), // naga eyes
  ];
  for (let y = 100; y <= 112; y += 5) for (let x = 47 + ((y / 5) % 2) * 2; x < 63; x += 4) holes.push(rect(x, y, 2, 1)); // scales on the skirt
  for (const [x, y] of [[34, 182], [48, 186], [62, 180], [72, 190], [40, 193], [58, 194]]) holes.push(`M${x},${y} l6,-2 l3,3 l-5,2 Z`); // stone texture
  for (const y of [70, 76, 82]) holes.push(`M24,${y - 14} L44,${y} L44,${y + 1} L24,${y - 13} Z`, `M86,${y - 14} L66,${y} L66,${y + 1} L86,${y - 13} Z`); // feathers
  return (
    <Frame
      w={110}
      id="lm-kratie"
      holes={holes}
      className={className}
      masked={
        <>
          <path d="M24,200 L32,150 L78,150 L86,200 Z" />
          <path d="M38,150 C36,140 37,132 40,128 L46,130 C46,138 46,144 47,150 Z M72,150 C74,140 73,132 70,128 L64,130 C64,138 64,144 63,150 Z" />
          <path d="M36,128 L35,120 L43,118 L47,125 L41,130 Z M74,128 L75,120 L67,118 L63,125 L69,130 Z" />
          <path d={`${rect(48, 112, 6, 32)}${rect(56, 112, 6, 32)}`} />
          <path d="M44,96 L66,96 L64,116 L46,116 Z" />
          <path d="M46,70 L64,70 L66,96 L44,96 Z" />
          <path d="M46,74 C36,66 28,58 20,48 L24,60 L20,64 L26,72 L24,78 L34,86 L46,90 Z M64,74 C74,66 82,58 90,48 L86,60 L90,64 L84,72 L86,78 L76,86 L64,90 Z" />
          <circle cx={55} cy={62} r={6} />
          <path d="M52,57 L55,49 L58,57 Z M53,65 L55,69 L57,65 Z" />
          <path d={rect(14, 24, 82, 18)} />
        </>
      }
      free={<path d="M47,72 L40,58 L39,42 M63,72 L70,58 L71,42" {...line} strokeWidth={4} />}
    />
  );
}

/* ------------------------------------------------ Ratanakiri: highland couple */

/** Highland couple facing each other with back baskets: he carries an axe, she offers a gourd. */
export function HighlandCouple({ className }: Props) {
  const holes = [
    rect(36, 59, 12, 1.2), rect(82, 57, 12, 1.2), // headbands
    rect(82, 160, 14, 1.2), rect(82, 120, 14, 1), // skirt hem and band
    rect(30, 175.5, 70, 1),
  ];
  for (let y = 78; y <= 100; y += 5) holes.push(rect(26, y, 9, 1), rect(96, y, 9, 1)); // basket weave
  for (let y = 180; y <= 190; y += 5) for (let x = 34 + ((y / 5) % 2) * 4; x < 96; x += 8) holes.push(rect(x, y, 5, 1)); // pedestal tiles
  return (
    <Frame
      w={130}
      id="lm-highland"
      holes={holes}
      className={className}
      masked={
        <>
          <path d={`${rect(10, 194, 110, 6)}${rect(26, 172, 78, 5)}${rect(30, 177, 70, 17)}`} />
          {/* him */}
          <path d="M24,72 L36,72 L36,106 L26,104 Z" />
          <path d="M36,70 L48,70 L50,108 L36,108 Z" />
          <path d={`${rect(37, 108, 5, 64)}${rect(44, 108, 5, 64)}`} />
          <circle cx={42} cy={62} r={6} />
          <path d="M26,56 L32,51 L35,59 Z" />
          {/* her */}
          <path d="M94,70 L108,68 L106,104 L94,104 Z" />
          <circle cx={100} cy={64} r={4} />
          <circle cx={105} cy={61} r={3} />
          <path d="M82,68 L94,68 L94,100 L82,100 Z M80,100 L96,100 L96,166 L82,166 Z" />
          <path d={`${rect(84, 166, 4, 6)}${rect(90, 166, 4, 6)}`} />
          <circle cx={88} cy={60} r={6} />
          <circle cx={92} cy={55} r={3} />
          <circle cx={70} cy={86} r={5} />
          <circle cx={70} cy={79} r={2.6} />
        </>
      }
      free={<path d="M31,59 L56,81 M48,78 L58,90 L64,91 M82,76 L74,84" {...line} strokeWidth={2.6} />}
    />
  );
}

/* --------------------------------------------------- Stung Treng: gear sign */

/** Toothed ring on top of the town sign, on a tapered pedestal. */
export function StungTrengSign({ className }: Props) {
  const teeth: string[] = [];
  for (let a = 126; a <= 414; a += 16) teeth.push(`M${polar(45, 70, a - 5, 21)} L${polar(45, 70, a + 4, 29)} L${polar(45, 70, a + 5, 21)} Z`);
  const holes = [
    circleHole(45, 70, 16), // ring opening
    rect(21, 115, 48, 1), rect(21, 125, 48, 1), // sign border
    rect(24, 118, 7, 4), rect(33, 118, 9, 4), rect(44, 118, 6, 4), rect(52, 118, 12, 4), // lettering
    rect(38, 130, 14, 1.4),
    "M45,168 L49,175 L41,175 Z", // emblem
    "M31,142 L59,142 L64,198 L26,198 Z M33,144 L35,196 L55,196 L57,144 Z",
  ];
  return (
    <Frame
      w={90}
      id="lm-stungtreng"
      holes={holes}
      className={className}
      masked={
        <>
          <path d="M22,200 L28,138 L62,138 L68,200 Z" />
          <path d={rect(25, 135, 40, 4)} />
          <path d="M18,112 L72,112 L72,128 L58,128 L52,136 L38,136 L32,128 L18,128 Z" />
          <path d={rect(41, 92, 8, 20)} />
          <circle cx={45} cy={70} r={22} />
          <path d={teeth.join("")} />
        </>
      }
    />
  );
}
