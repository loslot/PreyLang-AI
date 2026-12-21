/**
 * Planet layout for the login solar system. Distances and sizes are compressed for a clear
 * picture; orbital speeds follow Kepler's ordering (inner planets faster) on a softened curve,
 * eccentricities and axial tilts are loosely real.
 */
export type PlanetSpec = {
  name: { en: string; km: string };
  kind: number; // shader KIND
  radius: number;
  orbit: number; // semi-major axis
  ecc: number;
  incl: number; // orbit inclination, radians
  period: number; // real orbital period in years
  day: number; // spin speed, rad/s (negative = retrograde)
  tilt: number; // axial tilt, radians
  atmo?: { color: [number, number, number]; strength: number; shell: number };
  tintA?: [number, number, number];
  tintB?: [number, number, number];
  rings?: "saturn" | "faint";
  moon?: boolean;
  clouds?: boolean;
};

const deg = Math.PI / 180;

export const SUN_RADIUS = 1.9;

export const PLANETS: PlanetSpec[] = [
  { name: { en: "Mercury", km: "ពុធ" }, kind: 0, radius: 0.26, orbit: 4.0, ecc: 0.2, incl: 3 * deg, period: 0.24, day: 0.05, tilt: 0.03 * deg,
    tintA: [0.32, 0.3, 0.29], tintB: [0.6, 0.58, 0.55] },
  { name: { en: "Venus", km: "សុក្រ" }, kind: 1, radius: 0.468, orbit: 5.5, ecc: 0.02, incl: 1.5 * deg, period: 0.62, day: -0.02, tilt: 177 * deg,
    atmo: { color: [1, 0.82, 0.5], strength: 0.9, shell: 1.07 } },
  { name: { en: "Earth", km: "ផែនដី" }, kind: 2, radius: 0.52, orbit: 7.1, ecc: 0.03, incl: 0, period: 1, day: 0.22, tilt: 23.4 * deg,
    atmo: { color: [0.3, 0.6, 1], strength: 1.2, shell: 1.08 }, moon: true, clouds: true },
  { name: { en: "Mars", km: "អង្គារ" }, kind: 3, radius: 0.351, orbit: 8.8, ecc: 0.09, incl: 1.8 * deg, period: 1.88, day: 0.21, tilt: 25 * deg,
    atmo: { color: [1, 0.55, 0.35], strength: 0.35, shell: 1.05 } },
  { name: { en: "Jupiter", km: "ព្រហស្បតិ៍" }, kind: 4, radius: 1.365, orbit: 12.4, ecc: 0.05, incl: 1.3 * deg, period: 11.86, day: 0.42, tilt: 3 * deg,
    atmo: { color: [1, 0.85, 0.65], strength: 0.25, shell: 1.04 } },
  { name: { en: "Saturn", km: "សៅរ៍" }, kind: 5, radius: 1.118, orbit: 16.4, ecc: 0.055, incl: 2.5 * deg, period: 29.46, day: 0.38, tilt: 26.7 * deg,
    atmo: { color: [1, 0.88, 0.62], strength: 0.25, shell: 1.04 }, rings: "saturn" },
  { name: { en: "Uranus", km: "អ៊ុយរ៉ានុស" }, kind: 6, radius: 0.728, orbit: 20.2, ecc: 0.046, incl: 0.8 * deg, period: 84, day: -0.3, tilt: 97.8 * deg,
    atmo: { color: [0.55, 0.92, 1], strength: 0.8, shell: 1.07 }, rings: "faint" },
  { name: { en: "Neptune", km: "ណិបទូន" }, kind: 7, radius: 0.702, orbit: 23.4, ecc: 0.01, incl: 1.8 * deg, period: 164.8, day: 0.32, tilt: 28 * deg,
    atmo: { color: [0.35, 0.55, 1], strength: 0.9, shell: 1.07 } },
];

/**
 * Angular speed along the orbit (rad/s), on a flatter curve than Kepler so every planet visibly travels:
 * Mercury ≈ 14 s a lap, Earth ≈ 26 s, Jupiter ≈ 1 min, Neptune ≈ 3 min.
 */
export const orbitSpeed = (period: number) => 0.24 / Math.pow(period, 0.42);

/** Colour of a planet's trail and transit glow: its atmosphere, else its surface tint. */
export const glowColor = (spec: PlanetSpec): [number, number, number] => spec.atmo?.color ?? spec.tintB ?? [0.8, 0.8, 0.8];
