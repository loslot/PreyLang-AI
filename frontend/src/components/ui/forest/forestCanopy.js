/**
 * Forest canopy seen from above: a million leaf pixels, wind, birds. Raw WebGL2, no libraries.
 * Same engine as public/forest-background.html (the standalone version with the full-page demo).
 * startForest() draws into the given canvas and returns { update, stop }, or null without WebGL2.
 */
export const FOREST_DEFAULTS = {
  blackAndWhite: true,  // true = high-contrast grayscale, false = forest greens
  opacity: 0.10,        // forest strength over the background, 0 to 1
  birdOpacity: 0.10,    // bird strength over the background, 0 to 1
  flock: 16,            // birds per scroll flock (0 = none)
  hoverBirds: 4,        // birds startled by moving the mouse (0 = none)
  birdSize: 1,          // bird scale
  leaves: 1000000,      // number of leaf pixels
  leafSize: 1,          // leaf pixel scale
  zoom: 1,              // above 1 = closer to the trees, below 1 = higher up
  wind: 1,              // wind strength (0 = calm)
  push: 1,              // how hard the cursor and clicks blow the leaves
  parallax: 1,          // how much the view leans with the mouse
  assemble: 3,          // intro length in seconds (0 = skip it)
  seed: 7,              // change it for a different forest
  background: [6 / 255, 6 / 255, 6 / 255], // colour the forest fades toward, 0 to 1 per channel
  ink: null,            // for light pages: colour of the shaded leaves, e.g. [0.05, 0.30, 0.20]
  clouds: 0,            // 0 = off; up to 1 = clouds roll in while holding or scrolling (replaces the scroll flocks)
  cloudColor: [1, 1, 1],
  reducedMotion: false  // true = still forest, no birds (the system setting is always respected)
};

export function startForest(canvas, options = {}) {
  const CONFIG = { ...FOREST_DEFAULTS, ...options };
  const listeners = new AbortController(), { signal } = listeners;
  const VIEW_AREA = 5600;       // world units the screen shows; a large tree is about 13 wide
  const MARGIN = 1.1;           // forest beyond the screen edge, for wind and parallax
  const CAMERA = 130;           // drone height
  const UNDERGROWTH = 0.08;     // share of leaves on the forest floor
  const FLOCK_GAP = 0.8;        // seconds between scroll flocks
  const MAX_BIRDS = 96, BLOWS = 6, RINGS = 4;

  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: true, powerPreference: "high-performance" });
  if (!gl) return null;

  // ------------------------------------------------------------------ shaders

  const COMMON = `#version 300 es
  precision highp float;
  uniform vec2 uScale;   // world units to clip space
  uniform vec2 uLean;    // mouse parallax per unit of height
  uniform float uPx;     // device pixels per world unit
  uniform float uTime;
  uniform vec3 uBg;
  uniform float uOpacity;
  uniform bool uMono;
  uniform vec4 uInk;     // light pages: colour of the shaded side of the crowns (w = on)
  float cover = 1.0;     // light pages: 0 = bare page, 1 = crown
  const float CAMERA = ${CAMERA.toFixed(1)};
  float persp(float z) { return CAMERA / (CAMERA - z); }
  vec4 project(vec3 p) {
    return vec4((p.xy + uLean * (p.z - 5.0)) * persp(p.z) * uScale, -p.z / CAMERA, 1.0);
  }
  // Grayscale with extra contrast, then fade toward the background colour.
  vec3 grade(vec3 c) {
    // Light page: the gaps stay page-coloured. Crowns go from ink in the shade to their own fresh green in the sun.
    if (uInk.w > 0.0) {
      vec3 fresh = mix(vec3(0.50, 0.78, 0.46), c / max(max(c.r, max(c.g, c.b)), 0.02) * 0.84, 0.5);
      return mix(uBg, mix(uInk.rgb, fresh, smoothstep(0.0, 0.55, dot(c, vec3(0.299, 0.587, 0.114)))), uOpacity * cover);
    }
    if (uMono) c = vec3(pow(smoothstep(0.02, 0.92, dot(c, vec3(0.299, 0.587, 0.114))), 0.85));
    return mix(uBg, min(c, 1.0), uOpacity);
  }
  const vec4 HIDDEN = vec4(2.0, 2.0, 2.0, 1.0);
  `;

  const LEAF_VS = COMMON + `
  layout(location = 0) in vec4 aPos;    // x, y, z, random (normalised int16)
  layout(location = 1) in vec2 aTree;   // trunk position
  layout(location = 2) in vec3 aColor;  // colour with sun and shadow baked in
  layout(location = 3) in vec4 aRand;   // tree phase, size, flutter phase, flutter speed
  uniform vec3 uSpan;                   // half width, half height, max height
  uniform float uLeaf;
  uniform float uIntro;                 // 0 to 1
  uniform float uWind;
  uniform float uPush;
  uniform vec4 uBlow[${BLOWS}];         // x, y, strength, radius
  uniform vec4 uRing[${RINGS}];         // x, y, start time, strength
  flat out vec3 vColor;

  const vec2 WIND = vec2(0.90, -0.436);

  float gust(vec2 p) {
    float a = dot(p, WIND), b = dot(p, vec2(0.436, 0.90));
    float g = 0.5 + 0.5 * sin(a * 0.085 - uTime * 0.95 + 1.4 * sin(b * 0.05 + uTime * 0.13));
    return g * g + 0.35 * (0.5 + 0.5 * sin(a * 0.23 + b * 0.12 - uTime * 1.9));
  }
  float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  void main() {
    vec3 p = aPos.xyz * uSpan;
    vec2 tree = aTree * uSpan.xy;
    float r = aPos.w;
    float high = p.z / 10.0;
    float grow = 1.0;

    // Wind: the whole tree leans with the gust at its trunk, each leaf flutters by itself.
    float g = gust(tree) * uWind;
    float phase = aRand.x * 6.283;
    float bend = high * sqrt(high + 0.01);
    p.xy += bend * (WIND * g * 0.95 + 0.14 * uWind * vec2(sin(uTime * 1.5 + phase), cos(uTime * 1.2 + phase * 1.7)));
    float beat = uTime * (4.0 + 5.0 * aRand.w) + aRand.z * 6.283;
    vec2 flutter = vec2(sin(beat), cos(beat * 0.83 + r * 9.0));
    p.xy += flutter * 0.07 * (0.25 + g) * min(uWind, 2.0) * step(0.5, p.z);
    float light = 1.0 + 0.16 * min(g, 1.5) * flutter.x;

    // Cursor downwash: leaves part outward, get pressed down and shiver, then settle as strength fades.
    vec2 shove = vec2(0.0);
    float pressed = 0.0;
    for (int i = 0; i < ${BLOWS}; i++) {
      vec4 b = uBlow[i];
      if (b.z < 0.004) continue;
      vec2 d = p.xy - b.xy;
      float q = dot(d, d) / (b.w * b.w);
      if (q >= 1.0) continue;
      float len = max(length(d), 0.05), w = (1.0 - q) * (1.0 - q) * b.z;
      shove += d / len * w * smoothstep(0.0, 0.16, q) * (0.75 + 0.5 * r + 0.22 * sin(len * 2.4 - uTime * 15.0));
      pressed += w;
    }
    // Click: a ring of wind travels outward.
    for (int i = 0; i < ${RINGS}; i++) {
      vec4 k = uRing[i];
      float age = uTime - k.z;
      if (k.w <= 0.0 || age < 0.0 || age > 3.2) continue;
      vec2 d = p.xy - k.xy;
      float len = max(length(d), 0.05), x = (len - age * 27.0) / 3.6;
      float w = exp(-x * x) * k.w * (1.0 - age / 3.2);
      shove += d / len * w * (0.8 + 0.7 * r);
      light += 0.6 * w;
    }
    float amount = length(shove);
    if (amount > 0.0) shove *= min(amount, 1.6) / amount;
    p.xy += shove * uPush * 3.8 * (0.35 + 0.65 * min(high, 1.2));
    p.z *= 1.0 - 0.42 * min(pressed * uPush, 1.0);

    // Slow cloud shadows.
    vec2 c = p.xy * 0.032 - uTime * vec2(0.045, -0.022);
    float cloud = noise(c) * 0.67 + noise(c * 2.1 + 7.3) * 0.33;
    light *= mix(0.55, 1.0, smoothstep(0.32, 0.56, cloud));

    // Intro: leaves fall from the sky, centre first and lower branches first.
    if (uIntro < 1.0) {
      float wait = 0.50 * length(tree / uSpan.xy) / 1.414 + 0.10 * min(high, 1.0) + 0.08 * r;
      float f = clamp((uIntro - wait) / 0.32, 0.0, 1.0);
      if (f <= 0.0) { gl_Position = HIDDEN; gl_PointSize = 1.0; vColor = uBg; return; }
      float up = pow(1.0 - f, 2.2);
      p.z += up * (55.0 + 25.0 * r);
      p.xy += up * 7.0 * vec2(sin(f * 7.0 + phase), cos(f * 6.0 + aRand.z * 6.283));
      grow = smoothstep(0.0, 0.25, f);
    }

    gl_Position = project(p);
    gl_PointSize = max(1.0, uLeaf * uPx * (0.7 + 0.6 * aRand.y) * min(persp(p.z), 1.7) * grow);
    cover = mix(0.3, 1.0, smoothstep(0.5, 6.0, aPos.z * uSpan.z));
    vColor = grade(aColor * light);
  }`;

  const LEAF_FS = `#version 300 es
  precision mediump float;
  flat in vec3 vColor;
  out vec4 o;
  void main() { o = vec4(vColor, 1.0); }`;

  const BIRD_VS = COMMON + `
  layout(location = 0) in vec4 aPoint;  // forward, side, part (0 body, 1 wing, 2 beak), shade
  layout(location = 1) in vec4 iStart;  // x, y, direction, start time
  layout(location = 2) in vec4 iFly;    // speed, swerve, phase, size
  layout(location = 3) in vec3 iMore;   // height, life, swerve rate
  uniform bool uShadow;
  uniform float uPoint;
  out vec4 vColor;

  void main() {
    float age = uTime - iStart.w;
    if (age <= 0.0 || age >= iMore.y) { gl_Position = HIDDEN; gl_PointSize = 1.0; vColor = vec4(0.0); return; }

    // Path: slow start, speeding up, with a gentle swerve.
    float slow = exp(-age / 0.9), turn = iMore.z * age + iFly.z, amp = iFly.y;
    float along = iFly.x * (age - 0.9 * (1.0 - slow));
    float side = amp * (sin(turn) - sin(iFly.z));
    float heading = iStart.z + atan(amp * iMore.z * cos(turn), iFly.x * (1.0 - slow) + 6.0);
    vec2 dir = vec2(cos(iStart.z), sin(iStart.z));
    vec2 at = iStart.xy + dir * along + vec2(-dir.y, dir.x) * side;
    float rise = smoothstep(0.0, 1.25, age);
    float z = mix(0.5, iMore.x, rise);

    // Flap hard at first, then mix in short glides. The outer wing trails the inner wing.
    float beat = 11.0 * age + 6.0 * (1.0 - exp(-age * 0.8)) + iFly.z * 5.0;
    float power = mix(1.0, 0.45 + 0.55 * smoothstep(-0.5, 0.3, sin(age * 1.7 + iFly.z)), smoothstep(1.2, 2.2, age));
    vec3 q = vec3(aPoint.xy, 0.0);
    float shade = aPoint.w;
    if (aPoint.z == 1.0) {
      float reach = abs(q.y);
      float lift = 0.12 + 0.95 * power * sin(beat - reach * 0.9);
      q.y = sign(q.y) * reach * cos(lift);
      q.z = reach * sin(lift);
      q.x -= reach * 0.16 * max(0.0, sin(lift));
      shade *= 1.0 - 0.28 * sin(lift);
    }
    // Bank into the turn.
    float bank = clamp(-amp * iMore.z * iMore.z * sin(turn) * 0.16, -0.75, 0.75) * rise;
    q.yz = mat2(cos(bank), sin(bank), -sin(bank), cos(bank)) * q.yz;
    shade *= 1.0 + 0.3 * bank * sign(aPoint.y);
    q *= iFly.w;
    vec2 f = vec2(cos(heading), sin(heading));
    vec3 p = vec3(at + f * q.x + vec2(-f.y, f.x) * q.y, z + q.z);

    if (uShadow) {
      // Sun is upper left, so the shadow falls lower right, further away as the bird climbs.
      float h = max(0.0, z - 6.0);
      p = vec3(p.xy + vec2(0.62, -0.62) * h, 6.0);
      gl_Position = project(p);
      gl_PointSize = max(2.0, uPoint * uPx * iFly.w * (5.0 + 0.25 * h));
      vColor = vec4(grade(vec3(0.0)), 0.17 * rise * rise);
      return;
    }
    gl_Position = project(p);
    gl_PointSize = max(1.0, uPoint * uPx * iFly.w * persp(z) * 1.3);
    vec3 tint = aPoint.z == 2.0 ? vec3(1.0, 0.68, 0.25) : vec3(1.0, 0.98, 0.93);
    vec3 paint = uInk.w > 0.0 ? vec3(0.16 * (1.0 - shade)) : tint * shade * (uMono ? 0.85 : 1.0); // dark birds on light pages
    vColor = vec4(grade(paint), 1.0);
  }`;

  const BIRD_FS = `#version 300 es
  precision mediump float;
  in vec4 vColor;
  uniform bool uShadow;
  out vec4 o;
  void main() {
    float a = vColor.a;
    if (uShadow) { vec2 d = gl_PointCoord * 2.0 - 1.0; float s = max(0.0, 1.0 - dot(d, d)); a *= s * s; }
    o = vec4(vColor.rgb * a, a);
  }`;

  // Clouds between the drone and the trees: one full-screen triangle of warped noise.
  const CLOUD_VS = `#version 300 es
  out vec2 vAt;
  void main() {
    vAt = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
    gl_Position = vec4(vAt, 0.0, 1.0);
  }`;

  const CLOUD_FS = `#version 300 es
  precision highp float;
  in vec2 vAt;
  uniform vec2 uHalf;     // half the view, in world units
  uniform float uFlow;    // drift clock
  uniform float uSlide;   // moves with the scroll
  uniform float uAmount;  // 0 clear, 1 cloudy
  uniform float uStrength;
  uniform vec3 uBg;
  uniform vec3 uColor;
  out vec4 o;
  float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { sum += a * noise(p); p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.03 + 11.7; a *= 0.5; }
    return sum;
  }
  void main() {
    vec2 p = vAt * uHalf * 0.05 + vec2(-uFlow * 0.22, uFlow * 0.07 - uSlide) + 40.0;
    vec2 bend = vec2(fbm(p + uFlow * 0.05), fbm(p + 5.2 - uFlow * 0.04));
    vec2 q = p + 1.1 * bend;
    float n = fbm(q);
    // More of the sky fills in as the amount grows, instead of one flat fade.
    float low = mix(0.78, 0.34, uAmount);
    float body = smoothstep(low, low + 0.30, n) * smoothstep(0.0, 0.25, uAmount);
    float sun = clamp(0.62 + 2.6 * (n - fbm(q + vec2(-0.16, 0.16))), 0.0, 1.0); // lit from the upper left
    float a = body * uStrength;
    o = vec4(mix(mix(uBg, uColor, 0.62), uColor, sun) * a, a);
  }`;

  function program(vs, fs) {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s); gl.deleteShader(s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name;
      u[name.replace("[0]", "")] = gl.getUniformLocation(prog, name);
    }
    return { prog, u };
  }

  // ------------------------------------------------------------------ forest

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function randomFrom(seed) { // mulberry32
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const PALETTE = [ // colour, share of trees
    [[0.46, 0.88, 0.62], 0.16], // mint
    [[0.56, 0.84, 0.28], 0.20], // lime
    [[0.36, 0.64, 0.28], 0.32], // mid green
    [[0.18, 0.42, 0.22], 0.24], // dark green
    [[0.72, 0.84, 0.28], 0.08]  // yellow-green
  ];

  /** Large trees first, then medium, then small ones in the gaps. */
  function plantTrees(rand, hw, hh) {
    const trees = [], area = (4 * hw * hh) / 6800;
    for (const [tries, r0, r1, h0, h1, gap] of [
      [900, 5.0, 7.4, 8.0, 12.0, 0.88],
      [5000, 2.9, 4.6, 5.2, 8.6, 0.86],
      [16000, 1.2, 2.5, 2.4, 5.0, 0.84]
    ]) {
      for (let i = 0; i < tries * area; i++) {
        const r = r0 + (r1 - r0) * rand(), x = (rand() * 2 - 1) * hw, y = (rand() * 2 - 1) * hh;
        if (trees.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < ((t.r + r) * gap) ** 2)) continue;
        let pick = rand(), k = 0;
        while (k < PALETTE.length - 1 && (pick -= PALETTE[k][1]) > 0) k++;
        const tone = 0.78 + 0.4 * rand();
        trees.push({ x, y, r, h: h0 + (h1 - h0) * rand(), phase: rand(), color: PALETTE[k][0].map((c) => c * tone * (0.97 + 0.06 * rand())) });
      }
    }
    return trees;
  }

  /** Each crown is a dome of small round clumps with an uneven outline. */
  function growClumps(rand, trees) {
    const clumps = [];
    trees.forEach((t, tree) => {
      const size = 0.35 * Math.pow(t.r, 0.6), n = Math.max(9, Math.round(1.75 * (t.r / size) ** 2));
      const a = rand() * 6.283, b = rand() * 6.283;
      for (let i = 0; i < n; i++) {
        const q = Math.sqrt((i + 0.5) / n), th = i * 2.39996 + a + (rand() - 0.5) * 0.7;
        const rr = t.r * q * (0.93 + 0.12 * Math.sin(3 * th + a) + 0.08 * Math.sin(5 * th + b)) * (0.93 + 0.14 * rand());
        const dx = Math.cos(th) * rr, dy = Math.sin(th) * rr, dome = Math.sqrt(Math.max(0, 1 - q * q * 0.96));
        clumps.push({
          tree, x: t.x + dx, y: t.y + dy, z: t.h * (0.40 + 0.60 * dome) + (rand() - 0.5) * size * 0.9,
          r: size * (0.72 + 0.6 * rand()), nx: dx / t.r, ny: dy / t.r, nz: dome, tone: 0.82 + 0.36 * rand()
        });
      }
    });
    return clumps;
  }

  // Lets the browser breathe between slices (a message is not delayed like setTimeout).
  const pause = () => new Promise((done) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => { c.port1.close(); done(); };
    c.port2.postMessage(0);
  });

  /**
   * Builds all leaves in short slices so the page stays responsive. Every leaf picks a random clump,
   * so the buffer is already in shuffled order: drawing only the first part thins the forest evenly.
   */
  async function buildForest(viewW, viewH, cancelled) {
    const rand = randomFrom(CONFIG.seed), count = Math.max(1000, Math.round(CONFIG.leaves));
    const hw = (viewW / 2) * MARGIN, hh = (viewH / 2) * MARGIN, top = 16;
    const trees = plantTrees(rand, hw + 2, hh + 2), clumps = growClumps(rand, trees);
    await pause();

    // Lookup table: a clump appears as often as its area is large.
    let sum = 0;
    for (const c of clumps) sum += c.r * c.r;
    const table = new Uint32Array(1 << 18);
    for (let i = 0, k = 0, acc = clumps[0].r ** 2; i < table.length; i++) {
      while (k < clumps.length - 1 && acc < ((i + 0.5) / table.length) * sum) { k++; acc += clumps[k].r ** 2; }
      table[i] = k;
    }

    const X = new Float32Array(count), Y = new Float32Array(count), Z = new Float32Array(count);
    const lit = new Float32Array(count), owner = new Int32Array(count).fill(-1);
    const cell = 0.22, cols = Math.ceil((2 * hw) / cell) + 1, rows = Math.ceil((2 * hh) / cell) + 1;
    let height = new Float32Array(cols * rows);
    const at = (map, x, y) => {
      const i = ((x + hw) / cell) | 0, j = ((y + hh) / cell) | 0;
      return i < 0 || j < 0 || i >= cols || j >= rows ? 0 : map[j * cols + i];
    };
    const sun = [-0.55, 0.55, 0.63];
    let clock = performance.now();
    const breathe = async () => {
      if (performance.now() - clock > 12) { await pause(); clock = performance.now(); }
      return cancelled();
    };

    // 1. Crown leaves, on the upper side of their clump. They also fill the height map.
    for (let i = 0; i < count; i++) {
      if ((i & 8191) === 0 && await breathe()) return null;
      if (rand() < UNDERGROWTH) continue;
      const id = table[(rand() * table.length) | 0], c = clumps[id], t = trees[c.tree];
      const q = Math.sqrt(rand()), th = rand() * 6.2832, up = Math.sqrt(1 - q * q);
      const ox = Math.cos(th) * q, oy = Math.sin(th) * q, loose = 1 + 0.22 * rand();
      const x = c.x + ox * c.r * loose, y = c.y + oy * c.r * loose, z = Math.max(0.6, c.z + up * c.r * 0.95 - rand() * 0.25);
      let nx = c.nx * 0.55 + ox * 0.8, ny = c.ny * 0.55 + oy * 0.8, nz = c.nz * 0.55 + up * 0.8;
      const n = Math.hypot(nx, ny, nz) || 1;
      const face = Math.max(0, (nx * sun[0] + ny * sun[1] + nz * sun[2]) / n);
      X[i] = clamp(x, -hw, hw); Y[i] = clamp(y, -hh, hh); Z[i] = z; owner[i] = c.tree;
      // Sun on the leaf, darker between clumps and low in the crown.
      lit[i] = (0.16 + 1.05 * face * face) * (0.42 + 0.58 * up) * (0.35 + 0.65 * smooth(0.3, 0.85, z / t.h)) * c.tone * (0.78 + 0.44 * rand());
      const g = (((Y[i] + hh) / cell) | 0) * cols + (((X[i] + hw) / cell) | 0);
      if (z > height[g]) height[g] = z;
    }

    // 2. A blurred copy of the height map tells how deep a leaf sits below its surroundings.
    let blurred = height;
    for (const [step, stride, lines, n] of [[1, cols, rows, cols], [cols, 1, cols, rows], [1, cols, rows, cols], [cols, 1, cols, rows]]) {
      const out = new Float32Array(blurred.length), R = 5;
      for (let l = 0; l < lines; l++) {
        const base = l * stride;
        let acc = 0;
        for (let k = -R; k <= R; k++) acc += blurred[base + clamp(k, 0, n - 1) * step];
        for (let k = 0; k < n; k++) {
          out[base + k * step] = acc / (2 * R + 1);
          acc += blurred[base + Math.min(n - 1, k + R + 1) * step] - blurred[base + Math.max(0, k - R) * step];
        }
      }
      blurred = out;
      if (await breathe()) return null;
    }

    // 3. Undergrowth in the gaps, then shadows, colour and packing.
    const pos = new Int16Array(count * 4), trunk = new Int16Array(count * 2);
    const color = new Uint8Array(count * 4), extra = new Uint8Array(count * 4);
    const pack = (v) => Math.round(clamp(v, -1, 1) * 32767);
    for (let i = 0; i < count; i++) {
      if ((i & 4095) === 0 && await breathe()) return null;
      let base, tx, ty, phase;
      if (owner[i] < 0) {
        for (let k = 0; k < 6; k++) {
          X[i] = (rand() * 2 - 1) * hw; Y[i] = (rand() * 2 - 1) * hh;
          if (at(height, X[i], Y[i]) < 1.5) break;
        }
        Z[i] = rand() * rand() * 1.1; lit[i] = 0.10 + 0.22 * rand();
        base = PALETTE[3][0]; tx = X[i]; ty = Y[i]; phase = rand();
      } else {
        const t = trees[owner[i]];
        base = t.color; tx = t.x; ty = t.y; phase = t.phase;
      }
      // March toward the sun over the height map; the further the blocker, the softer the shadow.
      let block = 0;
      for (let s = 0.55; s < 9 && block < 1; s *= 1.38) {
        const over = at(height, X[i] - s * 0.707, Y[i] + s * 0.707) - (Z[i] + 0.3 + s * 0.81);
        if (over > 0) block = Math.max(block, over / (0.5 + s * 0.28));
      }
      const deep = smooth(0.2, 4.2, at(blurred, X[i], Y[i]) - Z[i]);
      const light = lit[i] * (1 - 0.80 * Math.min(1, block)) * (1 - 0.86 * deep);
      const a = i * 4;
      pos[a] = pack(X[i] / hw); pos[a + 1] = pack(Y[i] / hh); pos[a + 2] = pack(Z[i] / top); pos[a + 3] = pack(rand());
      trunk[i * 2] = pack(tx / hw); trunk[i * 2 + 1] = pack(ty / hh);
      for (let k = 0; k < 3; k++) color[a + k] = Math.min(255, base[k] * light * 330);
      extra[a] = phase * 255; extra[a + 1] = rand() * 255; extra[a + 2] = rand() * 255; extra[a + 3] = rand() * 255;
    }
    return { count, trees, span: [hw, hh, top], viewW, viewH, arrays: [pos, trunk, color, extra] };
  }

  // ------------------------------------------------------------------ birds

  const BIRD_STEP = 0.042;
  /** One bird seen from above, facing +x, wings out to about 1 on each side. */
  function birdPoints() {
    const pts = [], rand = randomFrom(3);
    for (let u = -0.68; u < 0.72; u += BIRD_STEP) for (let v = -1.02; v < 1.02; v += BIRD_STEP) {
      const s = Math.abs(v), grain = 0.94 + 0.1 * rand();
      const body = (u / 0.44) ** 2 + (v / 0.115) ** 2 < 1 || (u - 0.43) ** 2 + v * v < 0.0095;
      const beak = u >= 0.50 && u < 0.64 && s < (0.64 - u) * 0.34 + 0.012;
      const tail = u < -0.32 && u > -0.66 + s * 0.35 && s < 0.05 + (-0.32 - u) * 0.62;
      const lead = s < 0.4 ? 0.15 + 0.28 * s : 0.262 - (s - 0.4) * 0.78;
      const chord = 0.36 * Math.pow(Math.max(0, 1.02 - s), 0.55) * (0.93 + 0.07 * Math.cos(s * 48));
      const wing = s > 0.07 && s < 1 && u < lead && u > lead - chord;
      if (beak && !body) pts.push(u, v, 2, 0.8);
      else if (body) pts.push(u, v, 0, 1.0 * grain);
      else if (wing) pts.push(u, v, 1, (s > 0.74 ? 0.26 : 0.86 - 0.24 * ((lead - u) / chord)) * grain);
      else if (tail) pts.push(u, v, 0, (u < -0.56 + s * 0.35 ? 0.3 : 0.74) * grain);
    }
    return new Float32Array(pts);
  }

  const birdData = new Float32Array(MAX_BIRDS * 11);
  let nextBird = 0, birdsUntil = 0, birdsChanged = false;

  function release(n, x, y, angle, spread) {
    if (!forest || still) return;
    const far = Math.hypot(forest.viewW, forest.viewH);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * spread;
      const speed = 15 + Math.random() * 6, life = far / speed + 2.2, start = time + Math.random() * 0.55;
      birdData.set([
        x + Math.cos(a) * d, y + Math.sin(a) * d, angle + (Math.random() - 0.5) * 0.42, start,
        speed, 1.2 + Math.random() * 2.2, Math.random() * 6.283, (1.45 + Math.random() * 0.45) * CONFIG.birdSize,
        15 + Math.random() * 7, life, 0.9 + Math.random() * 0.7
      ], nextBird * 11);
      nextBird = (nextBird + 1) % MAX_BIRDS;
      birdsUntil = Math.max(birdsUntil, start + life);
    }
    birdsChanged = true;
    addRing(x, y, 0.35); // the take-off shakes the leaves a little
  }

  let lastFlock = -Infinity;
  /** up = true sends the flock up the screen (scrolling down). */
  function scrollFlock(up) {
    if (!forest || still || !visible || !ready() || time - lastFlock < FLOCK_GAP || CONFIG.flock < 1) return;
    lastFlock = time;
    const x = (Math.random() - 0.5) * forest.viewW * 0.6, y = (0.12 + Math.random() * 0.25) * forest.viewH;
    release(Math.min(CONFIG.flock, MAX_BIRDS), x, up ? -y : y, (up ? 1 : -1) * Math.PI / 2, 5.5);
  }

  // ------------------------------------------------------------------ GPU objects

  let cloudProg, noVao;
  let leafProg, birdProg, leafVao, birdVao, birdBuffer, birdCount, leafBuffers = [];

  function buffer(loc, data, size, type, normalised, stride = 0, offset = 0, divisor = 0) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, type, normalised, stride, offset);
    gl.vertexAttribDivisor(loc, divisor);
    return b;
  }

  function setupGl() {
    leafProg = program(LEAF_VS, LEAF_FS);
    birdProg = program(BIRD_VS, BIRD_FS);
    cloudProg = program(CLOUD_VS, CLOUD_FS);
    noVao = gl.createVertexArray();
    const pts = birdPoints();
    birdCount = pts.length / 4;
    birdVao = gl.createVertexArray();
    gl.bindVertexArray(birdVao);
    buffer(0, pts, 4, gl.FLOAT, false);
    birdBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, birdBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, birdData, gl.DYNAMIC_DRAW);
    [[1, 4, 0], [2, 4, 16], [3, 3, 32]].forEach(([loc, size, offset]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 44, offset);
      gl.vertexAttribDivisor(loc, 1);
    });
    gl.bindVertexArray(null);
    leafVao = null; leafBuffers = [];
  }

  function upload(f) {
    leafBuffers.forEach((b) => gl.deleteBuffer(b));
    if (leafVao) gl.deleteVertexArray(leafVao);
    leafVao = gl.createVertexArray();
    gl.bindVertexArray(leafVao);
    const [pos, trunk, color, extra] = f.arrays;
    leafBuffers = [
      buffer(0, pos, 4, gl.SHORT, true), buffer(1, trunk, 2, gl.SHORT, true),
      buffer(2, color, 3, gl.UNSIGNED_BYTE, true, 4), buffer(3, extra, 4, gl.UNSIGNED_BYTE, true)
    ];
    gl.bindVertexArray(null);
    f.arrays = null; // the GPU has them now
  }

  // ------------------------------------------------------------------ state, size, input

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const wantsStill = () => motion.matches || CONFIG.reducedMotion;
  let still = wantsStill(), visible = false;
  let forest = null, job = 0, lost = false, raf = 0;
  let time = 0, last = 0, introStart = 0, introFlock = false;
  let width = 1, height = 1, unit = 1, dpr = 1; // unit = CSS pixels per world unit
  let quality = 1, frames = 0, slowSum = 0;

  const introLength = () => Math.max(0, CONFIG.assemble);
  const intro = () => (still || !introLength() ? 1 : clamp((time - introStart) / introLength(), 0, 1));
  const ready = () => intro() >= 1;

  const mouse = { x: 0, y: 0, inside: false, sx: 0, sy: 0, power: 0, leanX: 0, leanY: 0, travel: 0, dx: 0, dy: 0, lastBirds: -Infinity, dropX: 0, dropY: 0 };
  const blows = new Float32Array(BLOWS * 4), rings = new Float32Array(RINGS * 4);
  let nextBlow = 1, nextRing = 0;
  const sky = { amount: 0, flow: 0, slide: 0, slideTo: 0, heldAt: Infinity, scrollUntil: -Infinity };

  function addRing(x, y, power) {
    rings.set([x, y, time, power], nextRing * 4);
    nextRing = (nextRing + 1) % RINGS;
  }
  const local = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const over = (px, py) => px >= 0 && py >= 0 && px <= width && py <= height;
  // Canvas pixels to world, at the height of an average tree top.
  const toWorld = (px, py) => {
    const k = (unit * CAMERA) / (CAMERA - 7);
    return [(px - width / 2) / k, (height / 2 - py) / k];
  };

  function resize() {
    width = Math.max(1, canvas.clientWidth); height = Math.max(1, canvas.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (forest) unit = Math.max(width / forest.viewW, height / forest.viewH); // always cover the screen
  }

  /** Grows a forest shaped like the current screen. The first one plays the intro. */
  async function plant(withIntro) {
    const mine = ++job;
    resize();
    const area = VIEW_AREA / (Math.max(0.2, CONFIG.zoom) ** 2), viewW = Math.sqrt((area * width) / height);
    const next = await buildForest(viewW, area / viewW, () => mine !== job || lost);
    if (!next || mine !== job || lost) return;
    upload(next);
    forest = next;
    resize();
    if (withIntro) { introStart = time; introFlock = false; }
    else if (!ready()) introStart = time - introLength();
    frames = -3; slowSum = 0; // ignore the upload hitch
    wake();
  }

  let resizeTimer = 0;
  const sizes = new ResizeObserver(() => {
    resize(); wake();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!forest) return void plant(true);
      const change = (width / height) / (forest.viewW / forest.viewH);
      if (change > 1.35 || change < 1 / 1.35) plant(false); // e.g. a phone was rotated
    }, 300);
  });
  sizes.observe(canvas);
  // Off screen: stop drawing completely.
  const sight = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) wake();
  });
  sight.observe(canvas);

  window.addEventListener("pointermove", (e) => {
    if (still || !visible) return;
    const [px, py] = local(e);
    if (!over(px, py)) return leave();
    const [x, y] = toWorld(px, py);
    if (mouse.inside) {
      const dx = x - mouse.x, dy = y - mouse.y;
      mouse.travel += Math.hypot(dx, dy);
      mouse.dx = mouse.dx * 0.8 + dx; mouse.dy = mouse.dy * 0.8 + dy;
    } else { mouse.sx = mouse.dropX = x; mouse.sy = mouse.dropY = y; mouse.travel = 0; mouse.dx = mouse.dy = 0; }
    mouse.x = x; mouse.y = y; mouse.inside = true;
    mouse.leanToX = clamp((px / width) * 2 - 1, -1, 1);
    mouse.leanToY = clamp(1 - (py / height) * 2, -1, 1);
    // Startle a small group after crossing some trees.
    if (CONFIG.hoverBirds > 0 && forest && ready() && mouse.travel > 22 && time - mouse.lastBirds > 1.3) {
      mouse.travel = 0; mouse.lastBirds = time;
      release(Math.min(CONFIG.hoverBirds, MAX_BIRDS), x, y, Math.atan2(mouse.dy, mouse.dx), 2.6);
    }
  }, { passive: true, signal });
  const leave = () => { mouse.inside = false; };
  document.documentElement.addEventListener("pointerleave", leave, { signal });
  window.addEventListener("blur", leave, { signal });
  window.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") leave(); }, { passive: true, signal });
  window.addEventListener("pointercancel", leave, { passive: true, signal });
  window.addEventListener("pointerdown", (e) => {
    const [px, py] = local(e);
    if (!still && forest && visible && over(px, py)) addRing(...toWorld(px, py), 1);
  }, { passive: true, signal });

  // Press and hold: clouds gather after a short moment, so plain clicks do not trigger them.
  const letGo = () => { sky.heldAt = Infinity; };
  window.addEventListener("pointerdown", (e) => {
    // Dragging a slider or pressing a button is not "holding the forest".
    if (e.target instanceof Element && e.target.closest("a, button, input, select, textarea, label, [role=slider]")) return;
    if (!still && visible && e.button === 0 && over(...local(e))) sky.heldAt = time;
  }, { passive: true, signal });
  for (const type of ["pointerup", "pointercancel", "contextmenu", "dragstart", "blur"]) window.addEventListener(type, letGo, { signal });

  /** d = scrolled distance in pixels, positive when moving down the page. */
  function scrolled(d) {
    if (!(CONFIG.clouds > 0)) return scrollFlock(d > 0);
    if (still || !visible) return;
    sky.scrollUntil = time + 0.45;
    sky.slideTo += clamp(d, -160, 160) * 0.0011;
  }

  window.addEventListener("wheel", (e) => { if (e.deltaY) scrolled(e.deltaY * 0.25); }, { passive: true, signal });
  let lastScroll = window.scrollY;
  window.addEventListener("scroll", () => {
    const d = window.scrollY - lastScroll;
    lastScroll = window.scrollY;
    if (d) scrolled(d);
  }, { passive: true, signal });
  // Phones: a swipe on a page too short to scroll counts as scrolling.
  let touchY = null;
  window.addEventListener("touchstart", (e) => { touchY = e.touches[0].clientY; }, { passive: true, signal });
  window.addEventListener("touchmove", (e) => {
    const d = touchY - e.touches[0].clientY;
    if (Math.abs(d) > 30) { touchY = e.touches[0].clientY; scrolled(d); }
  }, { passive: true, signal });

  // ------------------------------------------------------------------ frame

  function common(p, opacity) {
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.uScale, (2 * unit) / width, (2 * unit) / height);
    gl.uniform2f(p.u.uLean, -mouse.leanX * 0.1 * CONFIG.parallax, -mouse.leanY * 0.1 * CONFIG.parallax);
    gl.uniform1f(p.u.uPx, unit * dpr);
    gl.uniform1f(p.u.uTime, still ? 0 : time);
    gl.uniform3fv(p.u.uBg, CONFIG.background);
    gl.uniform1f(p.u.uOpacity, clamp(opacity, 0, 1));
    gl.uniform1i(p.u.uMono, CONFIG.blackAndWhite ? 1 : 0);
    gl.uniform4f(p.u.uInk, ...(CONFIG.ink || [0, 0, 0]), CONFIG.ink ? 1 : 0);
  }

  function updateInput(dt) {
    const near = (rate) => 1 - Math.exp(-dt * rate);
    mouse.sx += (mouse.x - mouse.sx) * near(12);
    mouse.sy += (mouse.y - mouse.sy) * near(12);
    mouse.power += ((mouse.inside ? 1 : 0) - mouse.power) * near(mouse.inside ? 5 : 2);
    mouse.leanX += ((mouse.leanToX || 0) - mouse.leanX) * near(2.5);
    mouse.leanY += ((mouse.leanToY || 0) - mouse.leanY) * near(2.5);
    // Slot 0 follows the cursor; the others are left behind as a wake that fades out.
    blows.set([mouse.sx, mouse.sy, mouse.power, 7.5], 0);
    for (let i = 1; i < BLOWS; i++) blows[i * 4 + 2] *= Math.exp(-dt * 2.4);
    if (mouse.inside && Math.hypot(mouse.sx - mouse.dropX, mouse.sy - mouse.dropY) > 3.5) {
      blows.set([mouse.dropX, mouse.dropY, 0.6 * mouse.power, 6], nextBlow * 4);
      nextBlow = (nextBlow % (BLOWS - 1)) + 1;
      mouse.dropX = mouse.sx; mouse.dropY = mouse.sy;
    }
  }

  function updateSky(dt) {
    if (!(CONFIG.clouds > 0)) { sky.amount = 0; return; }
    const target = time - sky.heldAt > 0.18 ? 1 : time < sky.scrollUntil ? 0.8 : 0;
    sky.amount += (target - sky.amount) * (1 - Math.exp(-dt * (target > sky.amount ? 2.2 : 0.9)));
    if (target === 0 && sky.amount < 0.004) sky.amount = 0;
    sky.flow += dt * (0.35 + 0.9 * sky.amount);
    sky.slide += (sky.slideTo - sky.slide) * (1 - Math.exp(-dt * 4));
  }

  function drawSky() {
    if (still || sky.amount <= 0) return;
    const u = cloudProg.u;
    gl.useProgram(cloudProg.prog);
    gl.bindVertexArray(noVao);
    gl.uniform2f(u.uHalf, width / unit / 2, height / unit / 2);
    gl.uniform1f(u.uFlow, sky.flow);
    gl.uniform1f(u.uSlide, sky.slide);
    gl.uniform1f(u.uAmount, sky.amount);
    gl.uniform1f(u.uStrength, clamp(CONFIG.clouds, 0, 1));
    gl.uniform3fv(u.uBg, CONFIG.background);
    gl.uniform3fv(u.uColor, CONFIG.cloudColor);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }

  /** Too slow: draw fewer leaves, each a little larger, so the forest keeps its cover. */
  function watchSpeed(ms) {
    if (ms > 2000) return; // tab was asleep
    if (++frames <= 0) return;
    slowSum += ms;
    const mean = slowSum / frames;
    if (frames >= 45 || (frames >= 6 && mean > 70)) {
      if (mean > 24 && quality > 0.12) quality = Math.max(0.12, quality * (mean > 70 ? 0.5 : 0.75));
      frames = 0; slowSum = 0;
    }
  }

  function draw() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.depthMask(true);
    gl.clearColor(...CONFIG.background, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!forest) return;

    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    common(leafProg, CONFIG.opacity);
    const u = leafProg.u;
    gl.uniform3fv(u.uSpan, forest.span);
    const thin = Math.min(1, forest.count / 1e6) * quality;
    gl.uniform1f(u.uLeaf, (0.165 * CONFIG.leafSize) / Math.sqrt(thin) / Math.max(0.2, CONFIG.zoom));
    gl.uniform1f(u.uIntro, intro());
    gl.uniform1f(u.uWind, still ? 0 : Math.max(0, CONFIG.wind));
    gl.uniform1f(u.uPush, still ? 0 : Math.max(0, CONFIG.push));
    gl.uniform4fv(u.uBlow, blows);
    gl.uniform4fv(u.uRing, rings);
    gl.bindVertexArray(leafVao);
    gl.drawArrays(gl.POINTS, 0, Math.round(forest.count * quality));

    if (still || time > birdsUntil) return;
    gl.bindVertexArray(birdVao);
    if (birdsChanged) {
      gl.bindBuffer(gl.ARRAY_BUFFER, birdBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, birdData);
      birdsChanged = false;
    }
    common(birdProg, CONFIG.birdOpacity);
    gl.uniform1f(birdProg.u.uPoint, BIRD_STEP);
    // Shadows darken whatever is below; then the birds, hidden by leaves until they rise above them.
    gl.uniform1i(birdProg.u.uShadow, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.drawArraysInstanced(gl.POINTS, 0, birdCount, MAX_BIRDS);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1i(birdProg.u.uShadow, 0);
    gl.drawArraysInstanced(gl.POINTS, 0, birdCount, MAX_BIRDS);
  }

  function frame(now) {
    raf = 0;
    if (lost) return;
    const ms = now - last;
    last = now;
    if (!still) {
      const dt = clamp(ms / 1000, 0, 0.1);
      time += dt;
      updateInput(dt);
      updateSky(dt);
      if (forest) watchSpeed(ms);
      if (forest && !introFlock && time - introStart > introLength() + 0.6) { introFlock = true; scrollFlock(true); }
    }
    draw();
    if (forest) drawSky();
    if (!still && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function wake() {
    if (raf || lost || !visible) return;
    last = performance.now();
    frames = Math.min(frames, 0); slowSum = 0;
    raf = requestAnimationFrame(frame);
  }

  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); }, { signal });
  const applyMotion = () => {
    if (still === wantsStill()) return;
    still = wantsStill();
    blows.fill(0); rings.fill(0); mouse.power = mouse.leanX = mouse.leanY = 0; mouse.inside = false;
    birdData.fill(0); birdsUntil = 0; birdsChanged = true;
    introStart = time - introLength(); introFlock = true;
    wake();
  };
  motion.addEventListener("change", applyMotion, { signal });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; job++; forest = null; }, { signal });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; setupGl(); plant(false); }, { signal });

  function stop() {
    listeners.abort(); sizes.disconnect(); sight.disconnect();
    clearTimeout(resizeTimer); cancelAnimationFrame(raf);
    lost = true; job++; forest = null;
    gl.getExtension("WEBGL_lose_context")?.loseContext(); // frees the GPU memory right away
  }

  try {
    setupGl();
    plant(true);
  } catch (err) {
    console.error(err);
    stop();
    return null;
  }
  return {
    /** Change colours, opacity, wind and so on while running. leaves, zoom and seed need a restart. */
    update(next) { Object.assign(CONFIG, next); applyMotion(); wake(); },
    stop
  };
}
