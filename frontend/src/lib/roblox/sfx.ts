/**
 * Meme-style sound effects synthesised in code (no downloaded clips, so no
 * copyright or licence questions): bass "boom", whoosh, air-horn, sad trombone,
 * heartbeat, victory chime, record scratch. Output: 44.1 kHz mono 16-bit WAV.
 */

import { wavFromPcm } from '@/lib/gemini-tts';
import type { SfxName } from './edit-plan';

export type { SfxName };

export const SFX_RATE = 44100;

/** Deterministic noise so every render sounds the same. */
function noise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 0xffffffff) * 2 - 1; };
}

function env(t: number, attack: number, decay: number): number {
  return t < attack ? t / attack : Math.exp(-(t - attack) / decay);
}

function render(seconds: number, f: (t: number, i: number) => number): Float32Array {
  const n = Math.round(seconds * SFX_RATE);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = f(i / SFX_RATE, i);
  return out;
}

const TAU = Math.PI * 2;

/** Peak-normalised so no sound clips (noise-based ones can overshoot). */
export function synth(name: SfxName): Float32Array {
  const pcm = raw(name);
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.9) for (let i = 0; i < pcm.length; i++) pcm[i] = pcm[i]! * (0.9 / peak);
  return pcm;
}

function raw(name: SfxName): Float32Array {
  switch (name) {
    case 'boom': { // deep "vine boom"-like hit: falling sine + noise crack
      const r = noise(7);
      let phase = 0;
      return render(1.6, (t) => {
        const freq = 38 + 90 * Math.exp(-t * 9);
        phase += (TAU * freq) / SFX_RATE;
        const body = Math.sin(phase) * env(t, 0.004, 0.45);
        const crack = r() * env(t, 0.001, 0.05) * 0.5;
        return Math.tanh((body + crack) * 2.2) * 0.9;
      });
    }
    case 'whoosh': { // band-limited noise sweeping up then down
      const r = noise(11);
      let lp = 0;
      return render(0.55, (t) => {
        const k = 0.02 + 0.25 * Math.sin(Math.PI * (t / 0.55));
        lp += k * (r() - lp);
        return lp * Math.sin(Math.PI * (t / 0.55)) * 2.4;
      });
    }
    case 'airhorn': { // three detuned saws, two blasts
      const tones = [440, 554, 659];
      return render(1.2, (t) => {
        const blast = (t < 0.28 || (t > 0.38 && t < 1.15)) ? 1 : 0;
        let v = 0;
        for (const f of tones) v += ((t * f * (1 + 0.004 * Math.sin(t * 30))) % 1) * 2 - 1;
        return Math.tanh(v * 0.6) * blast * 0.55;
      });
    }
    case 'sadTrombone': { // "wah wah wah wahhh" falling notes with vibrato
      const notes = [[0, 0.45, 311], [0.5, 0.95, 294], [1.0, 1.45, 277], [1.5, 2.6, 262]] as const;
      let phase = 0;
      return render(2.6, (t) => {
        const note = notes.find(([a, b]) => t >= a && t < b);
        if (!note) return 0;
        const [a, b, f] = note;
        const local = t - a;
        const vib = note === notes[3] ? 1 + 0.02 * Math.sin(TAU * 6 * local) : 1;
        phase += (TAU * f * vib) / SFX_RATE;
        const shape = Math.min(1, local / 0.04) * Math.min(1, (b - t) / 0.06);
        return (Math.sin(phase) + 0.5 * Math.sin(phase * 2) + 0.25 * Math.sin(phase * 3)) * shape * 0.35;
      });
    }
    case 'heartbeat': { // lub-dub twice
      const beats = [0, 0.22, 0.8, 1.02];
      return render(1.4, (t) => {
        let v = 0;
        for (const b of beats) if (t >= b) v += Math.sin(TAU * 55 * (t - b)) * env(t - b, 0.005, 0.07);
        return Math.tanh(v * 1.8) * 0.9;
      });
    }
    case 'victory': { // bright arpeggio chime
      const notes = [523, 659, 784, 1047];
      return render(1.5, (t) => {
        let v = 0;
        notes.forEach((f, i) => { const s = i * 0.12; if (t >= s) v += Math.sin(TAU * f * (t - s)) * env(t - s, 0.005, 0.4); });
        return v * 0.3;
      });
    }
    case 'scratch': { // record scratch: noise through a fast wobbling resonance
      const r = noise(5);
      let lp = 0;
      return render(0.45, (t) => {
        const k = 0.05 + 0.4 * Math.abs(Math.sin(TAU * 7 * t));
        lp += k * (r() - lp);
        return lp * env(t, 0.005, 0.25) * 2.2;
      });
    }
  }
}

export function toWav(samples: Float32Array): Uint8Array {
  const pcm = new Uint8Array(samples.length * 2);
  const v = new DataView(pcm.buffer);
  for (let i = 0; i < samples.length; i++) v.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, samples[i]!)) * 32767), true);
  return wavFromPcm(pcm, SFX_RATE);
}

export function sfxDurationSec(name: SfxName): number {
  return synth(name).length / SFX_RATE;
}
