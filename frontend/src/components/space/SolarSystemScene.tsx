"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { usePrefs } from "@/lib/prefs";
import { makeLandTexture } from "./earthTexture";
import { PLANETS, SUN_RADIUS, glowColor, orbitSpeed, type PlanetSpec } from "./planets";
import {
  ATMO_FRAG, ATMO_VERT, CLOUD_FRAG, CORONA_FRAG, CORONA_VERT, ORBIT_FRAG, ORBIT_VERT, PLANET_FRAG, PLANET_VERT,
  RING_FRAG, RING_VERT, SKY_FRAG, SKY_VERT, STAR_FRAG, STAR_VERT, SUN_FRAG, TAIL_FRAG, TAIL_VERT,
} from "./shaders";

type Props = {
  /** Width in px covered by UI on the right; the camera centres the Sun in the space left over. */
  insetRight?: number;
  showLabels?: boolean;
  /** Called once the first frame is on screen, or with false when WebGL is unavailable. */
  onReady?: (ok: boolean) => void;
};

type Body = {
  spec: PlanetSpec;
  anchor: THREE.Group;
  spin: THREE.Object3D;
  clouds?: THREE.Mesh;
  moonPivot?: THREE.Group;
  orbitMat: THREE.ShaderMaterial;
  tail: { geo: THREE.BufferGeometry; pos: Float32Array; jitter: Float32Array; mat: THREE.ShaderMaterial };
  atmoMat?: THREE.ShaderMaterial;
  /** 0..1, how far the planet is across the Sun's disc as seen from the camera (eased). */
  transit: number;
  ringMat?: THREE.ShaderMaterial;
  angle: number;
  label: HTMLDivElement;
};

const TAU = Math.PI * 2;
/** Particles in each planet's comet tail. */
const TAIL_N = 56;

/**
 * Realistic, animated solar system for the sign-in pages. Plain Three.js (no extra deps),
 * procedural shader surfaces, one draw loop that pauses off-screen / in background tabs,
 * and a single still frame when reduced motion is on.
 * Drag to orbit the view, wheel or pinch to zoom, double-click to reset.
 */
export default function SolarSystemScene({ insetRight = 0, showLabels = true, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const opts = useRef({ insetRight, showLabels, onReady });
  opts.current = { insetRight, showLabels, onReady };
  const reframe = useRef<(() => void) | null>(null);
  const { reduceMotion, lang } = usePrefs();
  const langRef = useRef(lang);
  langRef.current = lang;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      opts.current.onReady?.(false);
      return;
    }
    const small = window.matchMedia("(max-width: 767px)").matches;
    const still = reduceMotion;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.75));
    renderer.setClearColor(0x020617, 1);
    const canvas = renderer.domElement;
    canvas.className = "absolute inset-0 h-full w-full";
    canvas.setAttribute("aria-hidden", "true");
    el.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 2400);
    const shared = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3() } };
    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

    // ---- Sky: gradient + nebula + distant galaxies, follows the camera so it sits at infinity.
    const sky = new THREE.Mesh(
      track(new THREE.SphereGeometry(1000, 48, 32)),
      track(new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: { uTime: shared.uTime }, side: THREE.BackSide, depthWrite: false })),
    );
    sky.renderOrder = -2;
    scene.add(sky);

    // ---- Stars: thousands of points, power-law brightness, colour temperature, twinkle.
    const starMat = track(new THREE.ShaderMaterial({
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      uniforms: { uTime: shared.uTime, uPixelRatio: { value: renderer.getPixelRatio() }, uTwinkle: { value: still ? 0 : 0.45 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const makeStars = (count: number, rMin: number, rMax: number, sizeK: number) => {
      const pos = new Float32Array(count * 3), size = new Float32Array(count), phase = new Float32Array(count), color = new Float32Array(count * 3);
      const tint = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * TAU, r = rMin + Math.random() * (rMax - rMin), s = Math.sqrt(1 - u * u);
        pos.set([r * s * Math.cos(a), r * u, r * s * Math.sin(a)], i * 3);
        const b = Math.pow(Math.random(), 5);
        size[i] = (1.1 + b * 4.2) * sizeK;
        phase[i] = Math.random();
        const temp = Math.random();
        tint.setRGB(temp < 0.15 ? 1 : temp > 0.8 ? 0.7 : 0.92, temp < 0.15 ? 0.82 : 0.9, temp < 0.15 ? 0.66 : 1);
        const k = 0.35 + b * 0.9;
        color.set([tint.r * k, tint.g * k, tint.b * k], i * 3);
      }
      const g = track(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
      g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
      g.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
      const p = new THREE.Points(g, starMat);
      p.renderOrder = -1;
      return p;
    };
    const farStars = makeStars(small ? 2600 : 6500, 500, 900, 1);
    const nearStars = makeStars(small ? 300 : 700, 120, 260, 1.15); // parallax layer
    scene.add(farStars, nearStars);

    // ---- Fine space dust drifting through the system.
    const dustMat = track(new THREE.ShaderMaterial({
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      uniforms: { uTime: shared.uTime, uPixelRatio: { value: renderer.getPixelRatio() }, uTwinkle: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const dust = (() => {
      const n = small ? 250 : 600, pos = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n), col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos.set([(Math.random() - 0.5) * 70, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 70], i * 3);
        size[i] = 1 + Math.random() * 1.4; ph[i] = Math.random();
        col.set([0.16, 0.2, 0.32], i * 3);
      }
      const g = track(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
      g.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
      g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
      const p = new THREE.Points(g, dustMat);
      scene.add(p);
      return p;
    })();

    // ---- Sun: animated granulation, limb darkening, corona with streamers and flares.
    const sphereHi = track(new THREE.SphereGeometry(1, small ? 48 : 72, small ? 32 : 48));
    const sun = new THREE.Mesh(sphereHi, track(new THREE.ShaderMaterial({ vertexShader: PLANET_VERT, fragmentShader: SUN_FRAG, uniforms: { uTime: shared.uTime } })));
    sun.scale.setScalar(SUN_RADIUS);
    scene.add(sun);
    const coronaSize = SUN_RADIUS * 9;
    const corona = new THREE.Mesh(
      track(new THREE.PlaneGeometry(coronaSize, coronaSize)),
      track(new THREE.ShaderMaterial({
        vertexShader: CORONA_VERT, fragmentShader: CORONA_FRAG,
        uniforms: { uTime: shared.uTime, uInner: { value: (SUN_RADIUS * 2) / coronaSize * 0.98 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      })),
    );
    scene.add(corona);

    // ---- Planets.
    const black = track(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1));
    black.needsUpdate = true;
    const earthMats: THREE.ShaderMaterial[] = [];
    const labelLayer = document.createElement("div");
    labelLayer.className = "pointer-events-none absolute inset-0 overflow-hidden";
    el.appendChild(labelLayer);

    const atmoShell = (spec: PlanetSpec, parent: THREE.Object3D) => {
      if (!spec.atmo) return undefined;
      const mat = track(new THREE.ShaderMaterial({
        vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG,
        uniforms: { uColor: { value: new THREE.Color(...spec.atmo.color) }, uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uStrength: { value: spec.atmo.strength } },
        side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const shell = new THREE.Mesh(sphereHi, mat);
      shell.scale.setScalar(spec.radius * spec.atmo.shell);
      parent.add(shell);
      return mat;
    };

    const bodies: Body[] = PLANETS.map((spec, idx) => {
      const orbitGroup = new THREE.Group();
      orbitGroup.rotation.set(spec.incl, idx * 0.7, 0);
      scene.add(orbitGroup);

      // Orbit path (ellipse with the Sun at one focus) with a fading trail.
      const a = spec.orbit, b = a * Math.sqrt(1 - spec.ecc * spec.ecc), c = a * spec.ecc;
      const N = 256, pts = new Float32Array((N + 1) * 3), ang = new Float32Array(N + 1);
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * TAU;
        pts.set([Math.cos(t) * a - c, 0, Math.sin(t) * b], i * 3);
        ang[i] = t;
      }
      const og = track(new THREE.BufferGeometry());
      og.setAttribute("position", new THREE.BufferAttribute(pts, 3));
      og.setAttribute("aAngle", new THREE.BufferAttribute(ang, 1));
      const orbitMat = track(new THREE.ShaderMaterial({
        vertexShader: ORBIT_VERT, fragmentShader: ORBIT_FRAG,
        uniforms: {
          uHead: { value: 0 }, uColor: { value: new THREE.Color(0x7dd3fc) }, uGlow: { value: new THREE.Color(...glowColor(spec)) },
          uBase: { value: 0.07 }, uTrail: { value: 0.95 }, uDecay: { value: 1.5 },
        },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      orbitGroup.add(new THREE.Line(og, orbitMat));

      // Comet tail: TAIL_N sparkling particles behind the planet, spreading out as they fall back.
      const tailPos = new Float32Array(TAIL_N * 3), tailT = new Float32Array(TAIL_N), tailPhase = new Float32Array(TAIL_N);
      const jitter = new Float32Array(TAIL_N * 2);
      for (let i = 0; i < TAIL_N; i++) {
        tailT[i] = i / (TAIL_N - 1);
        tailPhase[i] = Math.random();
        jitter[i * 2] = (Math.random() - 0.5) * 2;
        jitter[i * 2 + 1] = (Math.random() - 0.5) * 2;
      }
      const tailGeo = track(new THREE.BufferGeometry());
      tailGeo.setAttribute("position", new THREE.BufferAttribute(tailPos, 3));
      tailGeo.setAttribute("aT", new THREE.BufferAttribute(tailT, 1));
      tailGeo.setAttribute("aPhase", new THREE.BufferAttribute(tailPhase, 1));
      const tailMat = track(new THREE.ShaderMaterial({
        vertexShader: TAIL_VERT, fragmentShader: TAIL_FRAG,
        uniforms: {
          uTime: shared.uTime, uPixelRatio: { value: renderer.getPixelRatio() }, uSize: { value: 5 + spec.radius * 7 },
          uColor: { value: new THREE.Color(...glowColor(spec)) }, uBoost: { value: 0 },
        },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const tailPts = new THREE.Points(tailGeo, tailMat);
      tailPts.frustumCulled = false;
      orbitGroup.add(tailPts);

      const anchor = new THREE.Group();
      orbitGroup.add(anchor);
      const tilt = new THREE.Group();
      // Tilt toward the viewer's side so Saturn's (and Uranus's) rings open up instead of sitting edge-on.
      tilt.rotation.set(spec.tilt, 0, spec.tilt * 0.25);
      anchor.add(tilt);
      const mat = track(new THREE.ShaderMaterial({
        vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, defines: { KIND: spec.kind },
        uniforms: {
          uSun: shared.uSun, uTime: shared.uTime, uLand: { value: black },
          uAtmo: { value: new THREE.Color(...(spec.atmo?.color ?? [0, 0, 0])) }, uAtmoStrength: { value: spec.atmo ? spec.atmo.strength * 0.8 : 0 },
          uTintA: { value: new THREE.Color(...(spec.tintA ?? [0.4, 0.4, 0.4])) }, uTintB: { value: new THREE.Color(...(spec.tintB ?? [0.6, 0.6, 0.6])) },
        },
      }));
      if (spec.kind === 2) earthMats.push(mat);
      const spin = new THREE.Mesh(sphereHi, mat);
      spin.scale.setScalar(spec.radius);
      spin.rotation.y = Math.random() * TAU;
      tilt.add(spin);

      let clouds: THREE.Mesh | undefined;
      if (spec.clouds) {
        clouds = new THREE.Mesh(sphereHi, track(new THREE.ShaderMaterial({
          vertexShader: PLANET_VERT, fragmentShader: CLOUD_FRAG, uniforms: { uSun: shared.uSun, uTime: shared.uTime },
          transparent: true, depthWrite: false,
        })));
        clouds.scale.setScalar(spec.radius * 1.015);
        tilt.add(clouds);
      }
      const atmoMat = atmoShell(spec, anchor);

      let ringMat: THREE.ShaderMaterial | undefined;
      if (spec.rings) {
        const outer = spec.rings === "saturn" ? 2.3 : 2.05;
        ringMat = track(new THREE.ShaderMaterial({
          vertexShader: RING_VERT, fragmentShader: RING_FRAG,
          uniforms: {
            uSun: shared.uSun, uPlanet: { value: new THREE.Vector3() }, uPR: { value: spec.radius }, uScale: { value: 1 },
            uColor: { value: new THREE.Color(spec.rings === "saturn" ? 0xe8d6b0 : 0x9fc7d4) }, uOpacity: { value: spec.rings === "saturn" ? 1 : 0.5 },
            uFaint: { value: spec.rings === "saturn" ? 0 : 1 },
          },
          side: THREE.DoubleSide, transparent: true, depthWrite: false,
        }));
        const ring = new THREE.Mesh(track(new THREE.RingGeometry(1.2, outer, 192, 1)), ringMat);
        ring.rotation.x = -Math.PI / 2;
        // Child of a spinning group so the ring's fine structure turns with the planet.
        const ringSpin = new THREE.Group();
        ringSpin.scale.setScalar(spec.radius);
        ringSpin.add(ring);
        tilt.add(ringSpin);
        spin.userData.ringSpin = ringSpin;
      }

      let moonPivot: THREE.Group | undefined;
      if (spec.moon) {
        moonPivot = new THREE.Group();
        moonPivot.rotation.x = 0.09;
        anchor.add(moonPivot);
        const moon = new THREE.Mesh(sphereHi, track(new THREE.ShaderMaterial({
          vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, defines: { KIND: 0 },
          uniforms: {
            uSun: shared.uSun, uTime: shared.uTime, uLand: { value: black }, uAtmo: { value: new THREE.Color(0) }, uAtmoStrength: { value: 0 },
            uTintA: { value: new THREE.Color(0.42, 0.42, 0.42) }, uTintB: { value: new THREE.Color(0.72, 0.71, 0.69) },
          },
        })));
        moon.scale.setScalar(spec.radius * 0.27);
        moon.position.set(spec.radius * 2.1, 0, 0);
        moonPivot.add(moon);
      }

      const label = document.createElement("div");
      label.className = "space-label";
      label.innerHTML = `<span class="space-label-dot"></span><span class="space-label-text"></span>`;
      labelLayer.appendChild(label);

      return { spec, anchor, spin, clouds, moonPivot, orbitMat, tail: { geo: tailGeo, pos: tailPos, jitter, mat: tailMat }, atmoMat, ringMat, angle: Math.random() * TAU, label, transit: 0 };
    });

    let disposed = false;
    makeLandTexture().then((tex) => {
      if (disposed) { tex?.dispose(); return; }
      if (tex) { track(tex); earthMats.forEach((m) => { m.uniforms.uLand.value = tex; }); }
      if (still) render(performance.now());
    });

    // ---- Asteroid belt between Mars and Jupiter.
    const belt = (() => {
      const n = small ? 700 : 1800, pos = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n), col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const r = 10.0 + Math.pow(Math.random(), 0.8) * 1.4 + (Math.random() - 0.5) * 0.4, t = Math.random() * TAU;
        pos.set([Math.cos(t) * r, (Math.random() - 0.5) * 0.35, Math.sin(t) * r], i * 3);
        size[i] = 0.9 + Math.random() * 1.5; ph[i] = Math.random();
        const k = 0.25 + Math.random() * 0.35;
        col.set([k * 1.05, k * 0.95, k * 0.85], i * 3);
      }
      const g = track(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
      g.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
      g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
      const p = new THREE.Points(g, dustMat);
      scene.add(p);
      return p;
    })();

    // ---- Camera framing, pointer parallax, resize.
    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    if (!still) window.addEventListener("pointermove", onPointer, { passive: true });

    // ---- User transform: drag to orbit, wheel / pinch to zoom, double-click to reset.
    // `goal` is what the user asked for; `view` eases toward it each frame (instantly with reduced motion).
    const ZOOM_MIN = 0.4, ZOOM_MAX = 2.2, EL_MIN = 0.04, EL_MAX = 1.45;
    const goal = { az: 0, el: 0, zoom: 1 };
    const view = { az: 0, el: 0, zoom: 1 };
    const touches = new Map<number, { x: number; y: number }>();
    let pinchStart = 0, pinchZoom = 1;
    const redrawIfStill = () => { if (still) { Object.assign(view, goal); render(performance.now()); } };
    const clampGoal = () => {
      goal.zoom = THREE.MathUtils.clamp(goal.zoom, ZOOM_MIN, ZOOM_MAX);
      goal.el = THREE.MathUtils.clamp(goal.el, EL_MIN - 0.42, EL_MAX - 0.42);
    };
    const gap = () => {
      const [a, b] = [...touches.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { pinchStart = gap(); pinchZoom = goal.zoom; }
      canvas.dataset.dragging = "true";
    };
    const onMove = (e: PointerEvent) => {
      const prev = touches.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size >= 2) {
        if (pinchStart > 0) goal.zoom = pinchZoom * (pinchStart / Math.max(1, gap()));
      } else {
        goal.az -= dx * 0.006;
        goal.el += dy * 0.004;
      }
      clampGoal();
      redrawIfStill();
    };
    const onUp = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinchStart = 0;
      if (!touches.size) delete canvas.dataset.dragging;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); // zoom the scene instead of scrolling the page while over it
      goal.zoom *= Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
      clampGoal();
      redrawIfStill();
    };
    const onReset = () => { goal.az = 0; goal.el = 0; goal.zoom = 1; redrawIfStill(); };
    canvas.style.touchAction = "none";
    canvas.classList.add("space-canvas");
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("dblclick", onReset);

    let dist = 40, lookY = -1.2;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const inset = Math.min(opts.current.insetRight, w * 0.5);
      const visibleAspect = ((w - inset) / w) * camera.aspect;
      const half = Math.tan((camera.fov * Math.PI) / 360);
      // Fit roughly out to Saturn/Uranus horizontally; outer orbits may crop like a film frame.
      dist = THREE.MathUtils.clamp(17.5 / (half * Math.max(visibleAspect, 0.55)), 30, 78);
      // Beside a panel the Sun sits dead centre; full-width (phones) it rides slightly high.
      lookY = inset > 0 ? 0 : -1.2;
      if (inset > 0) camera.setViewOffset(w, h, inset / 2, 0, w, h);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      if (still) render(performance.now());
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const v = new THREE.Vector3();
    const w = new THREE.Vector3();
    const project = (o: THREE.Object3D) => {
      o.getWorldPosition(v).project(camera);
      return { x: (v.x * 0.5 + 0.5) * el.clientWidth, y: (-v.y * 0.5 + 0.5) * el.clientHeight, z: v.z };
    };

    let last = performance.now(), elapsed = 0, raf = 0, running = false, readySent = false, labelLang = "";
    const baseAz = -0.35;

    function render(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!still) elapsed += dt;
      const t = still ? 40 : elapsed;
      shared.uTime.value = t + 20;

      // Camera: slow cinematic drift, damped pointer parallax (paused while dragging), plus the user's own transform.
      const ease = Math.min(1, dt * 7);
      view.az += (goal.az - view.az) * ease;
      view.el += (goal.el - view.el) * ease;
      view.zoom += (goal.zoom - view.zoom) * ease;
      if (!touches.size) {
        pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 2.2);
        pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 2.2);
      }
      const az = baseAz + view.az + Math.sin(t * 0.025) * 0.12 + pointer.sx * 0.08;
      const el2 = THREE.MathUtils.clamp(0.42 + view.el + Math.sin(t * 0.018) * 0.03 - pointer.sy * 0.04, EL_MIN, EL_MAX);
      const d = dist * view.zoom;
      camera.position.set(Math.sin(az) * Math.cos(el2) * d, Math.sin(el2) * d, Math.cos(az) * Math.cos(el2) * d);
      camera.lookAt(0, lookY, 0);
      sky.position.copy(camera.position);
      farStars.position.copy(camera.position);
      nearStars.position.copy(camera.position).multiplyScalar(0.85);
      corona.quaternion.copy(camera.quaternion);

      sun.rotation.y = t * 0.02;
      dust.rotation.y = t * 0.004;
      belt.rotation.y = t * 0.018;

      const sunPos = shared.uSun.value;
      for (const body of bodies) {
        const { spec } = body;
        if (!still) body.angle += orbitSpeed(spec.period) * dt;
        const a = spec.orbit, b = a * Math.sqrt(1 - spec.ecc * spec.ecc), c = a * spec.ecc;
        body.anchor.position.set(Math.cos(body.angle) * a - c, 0, Math.sin(body.angle) * b);
        body.orbitMat.uniforms.uHead.value = ((body.angle % TAU) + TAU) % TAU;

        // Comet tail: points along the orbit behind the planet, same arc length for every planet,
        // drifting outward and up/down the further back they are.
        const tp = body.tail.pos, jit = body.tail.jitter, step = 0.075 / a;
        for (let i = 0; i < TAIL_N; i++) {
          const k = i / (TAIL_N - 1), ang = body.angle - i * step;
          const spread = k * k * (0.35 + spec.radius * 0.5);
          const wob = Math.sin(t * 1.7 + i * 0.6) * 0.05 * k;
          tp[i * 3] = Math.cos(ang) * (a + jit[i * 2] * spread + wob) - c;
          tp[i * 3 + 1] = jit[i * 2 + 1] * spread * 0.45;
          tp[i * 3 + 2] = Math.sin(ang) * (b + jit[i * 2] * spread + wob);
        }
        (body.tail.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        body.spin.rotation.y = t * spec.day;
        const rs = body.spin.userData.ringSpin as THREE.Object3D | undefined;
        if (rs) rs.rotation.y = t * spec.day * 0.2;
        if (body.clouds) body.clouds.rotation.y = t * spec.day * 1.18;
        if (body.moonPivot) body.moonPivot.rotation.y = t * 0.45;
        if (body.atmoMat || body.ringMat) {
          body.anchor.getWorldPosition(v);
          if (body.ringMat) body.ringMat.uniforms.uPlanet.value.copy(v);
          if (body.atmoMat) body.atmoMat.uniforms.uSunDir.value.copy(sunPos).sub(v).normalize();
        }
      }

      renderer.render(scene, camera);

      // Transit: a planet crossing in front of the Sun's disc (as seen from the camera) lights up from behind:
      // brighter atmosphere rim, a flaring comet tail and orbit trail, and a glowing label.
      const sunScreen = project(sun);
      const camToSun = camera.position.distanceTo(sun.position);
      const sunPx = (SUN_RADIUS / (camToSun * Math.tan((camera.fov * Math.PI) / 360))) * (canvas.clientHeight / 2);
      const tEase = still ? 1 : Math.min(1, dt * 5);
      for (const body of bodies) {
        body.anchor.getWorldPosition(w);
        const inFront = camera.position.distanceTo(w) < camToSun;
        const p = project(body.anchor);
        const off = Math.hypot(p.x - sunScreen.x, p.y - sunScreen.y);
        const goalT = inFront ? THREE.MathUtils.clamp(1 - (off - sunPx * 0.5) / (sunPx * 1.8), 0, 1) : 0;
        body.transit += (goalT - body.transit) * tEase;
        const tr = body.transit;
        if (body.atmoMat && body.spec.atmo) body.atmoMat.uniforms.uStrength.value = body.spec.atmo.strength * (1 + tr * 3);
        body.tail.mat.uniforms.uBoost.value = tr * 1.6;
        body.orbitMat.uniforms.uTrail.value = 0.95 + tr * 1.2;
        body.label.dataset.transit = String(tr > 0.25);
      }

      // Labels follow their planets; hidden behind the camera or when turned off.
      const show = opts.current.showLabels;
      const lng = langRef.current;
      for (const body of bodies) {
        if (labelLang !== lng) {
          const txt = body.label.querySelector(".space-label-text");
          if (txt) txt.textContent = body.spec.name[lng] ?? body.spec.name.en;
          body.label.lang = lng;
        }
        const p = project(body.anchor);
        const visible = show && p.z < 1;
        body.label.dataset.show = String(visible);
        if (visible) {
          const off = Math.max(10, body.spec.radius * 1400 / d);
          body.label.style.transform = `translate3d(${(p.x + off).toFixed(1)}px, ${(p.y - off * 0.6).toFixed(1)}px, 0)`;
        }
      }
      labelLang = lng;

      if (!readySent) {
        readySent = true;
        opts.current.onReady?.(true);
      }
    }

    const loop = (now: number) => {
      raf = 0;
      if (!running) return;
      render(now);
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (still || running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };
    let onScreen = true;
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen && !document.hidden) start(); else stop();
    });
    io.observe(el);
    const onVis = () => (document.hidden || !onScreen ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    const onLost = (e: Event) => { e.preventDefault(); stop(); opts.current.onReady?.(false); };
    canvas.addEventListener("webglcontextlost", onLost);

    resize();
    reframe.current = resize;
    if (still) render(performance.now()); else start();

    // Re-render a still frame when labels/lang change in reduced-motion mode.
    const stillTimer = still ? window.setInterval(() => render(performance.now()), 500) : 0;

    return () => {
      disposed = true;
      reframe.current = null;
      stop();
      if (stillTimer) window.clearInterval(stillTimer);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("dblclick", onReset);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      labelLayer.remove();
      canvas.remove();
    };
  }, [reduceMotion]);

  // The panel may be measured after the scene mounts (e.g. moving from login to register), so re-centre then.
  useEffect(() => { reframe.current?.(); }, [insetRight]);

  return <div ref={host} className="absolute inset-0 overflow-hidden" />;
}
