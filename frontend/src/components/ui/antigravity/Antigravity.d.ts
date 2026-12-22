import type { CSSProperties, JSX } from "react";

/** Types for Antigravity.jsx (React Bits, reactbits.dev). See that file for the defaults. */
export interface AntigravityProps {
  colors?: string[];
  color?: string;
  colorMode?: "flow" | "conic" | "radial" | "random";
  colorSpeed?: number;
  particleShape?: "capsule" | "sphere" | "box" | "tetrahedron";
  count?: number;
  particleSize?: number;
  particleVariance?: number;
  fieldMode?: "repel" | "attract";
  magnetRadius?: number;
  ringRadius?: number;
  fieldStrength?: number;
  waveAmplitude?: number;
  waveCount?: number;
  waveSpeed?: number;
  rotationSpeed?: number;
  pulseSpeed?: number;
  depthFactor?: number;
  ambient?: number;
  lerpSpeed?: number;
  autoAnimate?: boolean;
  interactive?: boolean;
  clickRipple?: boolean;
  clickBurst?: boolean;
  intro?: boolean;
  lightMode?: boolean;
  opacity?: number;
  maxDevicePixelRatio?: number;
  className?: string;
  style?: CSSProperties;
}

export default function Antigravity(props: AntigravityProps): JSX.Element;
