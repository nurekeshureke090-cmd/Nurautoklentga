/**
 * Built-in royalty-free kids' dance loop, synthesised in the browser (no samples,
 * no downloads): kick on every beat, clap on 2 & 4, off-beat hi-hat, square bass
 * and a happy pentatonic chiptune lead. Deterministic for a given bpm/seed.
 */

export const MUSIC_RATE = 22050;

const MELODIES = [
  [0, 2, 4, 2, 7, 4, 2, 0, 4, 4, 7, 9, 7, 4, 2, 4],
  [7, 9, 7, 4, 2, 4, 0, 2, 4, 7, 9, 12, 9, 7, 4, 2],
  [0, 0, 4, 7, 9, 7, 4, 2, 2, 4, 2, 0, 4, 2, 0, -3],
];
const BASS = [0, 0, 5, 5, 7, 7, 9, 9];

function noise(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (Math.imul(a ^ (a >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return (a / 4294967296) * 2 - 1; };
}

export function synthDanceLoop(durationSec: number, bpm: number, seed = 1): Float32Array {
  const n = Math.max(1, Math.floor(MUSIC_RATE * durationSec));
  const out = new Float32Array(n);
  const spb = Math.round((MUSIC_RATE * 60) / Math.max(40, bpm));
  const rnd = noise(seed * 7 + 3);
  const add = (start: number, len: number, f: (i: number, t: number) => number) => {
    const end = Math.min(n, start + len);
    for (let i = Math.max(0, start); i < end; i++) out[i]! += f(i - start, (i - start) / MUSIC_RATE);
  };
  const clapNoise = Float32Array.from({ length: Math.round(MUSIC_RATE * 0.15) }, () => rnd());
  const hatNoise = Float32Array.from({ length: Math.round(MUSIC_RATE * 0.04) }, () => rnd());
  const beats = Math.ceil(n / spb);
  for (let b = 0; b < beats; b++) {
    const s = b * spb;
    const section = Math.floor(b / 32) % MELODIES.length;
    const melody = MELODIES[section]!;
    const intro = b < 8; // first 2 bars: drums + bass only
    add(s, Math.round(MUSIC_RATE * 0.25), (_, t) => Math.sin(2 * Math.PI * (50 + 120 * Math.exp(-t * 30)) * t) * Math.exp(-t * 12) * 0.9);
    if (b % 2 === 1) add(s, clapNoise.length, (i, t) => clapNoise[i]! * Math.exp(-t * 25) * 0.45);
    add(s + (spb >> 1), hatNoise.length, (i, t) => hatNoise[i]! * Math.exp(-t * 120) * 0.22);
    const bf = 65.41 * 2 ** (BASS[b % 8]! / 12);
    add(s, spb, (_, t) => Math.sign(Math.sin(2 * Math.PI * bf * t)) * 0.16 * Math.exp(-t * 4));
    if (intro) continue;
    for (let h = 0; h < 2; h++) {
      const f = 523.25 * 2 ** (melody[(b * 2 + h) % melody.length]! / 12);
      add(s + h * (spb >> 1), spb >> 1, (_, t) => {
        const w = 2 * Math.PI * f * t;
        return (Math.sin(w) + 0.3 * Math.sign(Math.sin(w))) * 0.15 * Math.exp(-t * 6);
      });
    }
  }
  for (let i = 0; i < n; i++) {
    const t = i / MUSIC_RATE;
    const fade = Math.min(1, t / 0.5, (durationSec - t) / 1.5);
    out[i] = Math.tanh(out[i]! * Math.max(0, fade) * 1.2) * 0.8;
  }
  return out;
}

export function wavBytes(pcm: Float32Array, rate = MUSIC_RATE): Uint8Array {
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i]!)) * 32767, true);
  return new Uint8Array(buf);
}

/** Onset-strength envelope (100 frames/s) of mono PCM, for estimateBpm(). */
export function onsetEnvelope(pcm: Float32Array, rate: number, maxSec = 60): { env: Float32Array; envRate: number } {
  const hop = Math.round(rate / 100);
  const frames = Math.floor(Math.min(pcm.length, rate * maxSec) / hop);
  const env = new Float32Array(frames);
  let prev = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) e += pcm[i]! * pcm[i]!;
    // RMS rise (not log): loud drum hits dominate over quiet hi-hats on the off-beat.
    const l = Math.sqrt(e / hop);
    env[f] = f ? Math.max(0, l - prev) : 0;
    prev = l;
  }
  return { env, envRate: rate / hop };
}
