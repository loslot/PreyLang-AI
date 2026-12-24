/** The happy sound for a right quiz answer: four rising bells and a sparkle, made in code (no file to download). */
const RATE = 22050;
const SECONDS = 1.15;
let url: string | null = null;

export function chimeUrl(): string {
  if (url) return url;
  const n = Math.floor(RATE * SECONDS);
  const wave = new Float32Array(n);
  const bell = (at: number, hz: number, gain: number, fade: number) => {
    for (let i = Math.floor(at * RATE); i < n; i++) {
      const s = i / RATE - at;
      const tone = Math.sin(2 * Math.PI * hz * s) + 0.35 * Math.sin(4 * Math.PI * hz * s) + 0.12 * Math.sin(6 * Math.PI * hz * s);
      wave[i] += gain * Math.min(1, s / 0.006) * Math.exp(-s * fade) * tone;
    }
  };
  [523.25, 659.25, 783.99].forEach((hz, i) => bell(i * 0.1, hz, 0.24, 7)); // C E G
  bell(0.3, 1046.5, 0.3, 4.5); // high C
  [2093, 2637, 3136].forEach((hz, i) => bell(0.42 + i * 0.07, hz, 0.06, 9)); // sparkle

  const out = new DataView(new ArrayBuffer(44 + n * 2));
  const word = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); out.setUint32(4, 36 + n * 2, true); word(8, "WAVEfmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); // PCM, one channel
  out.setUint32(24, RATE, true); out.setUint32(28, RATE * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  word(36, "data"); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const end = Math.min(1, (n - i) / (RATE * 0.08)); // no click at the end
    out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, wave[i] * end)) * 32767, true);
  }
  url = URL.createObjectURL(new Blob([out.buffer], { type: "audio/wav" }));
  return url;
}
