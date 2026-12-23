/** Small deterministic, locally synthesised effects; no external downloads. */
import { synth, toWav, SFX_RATE } from './roblox/sfx';
import type { StudioSfxName } from './studio-effects';

function additional(name: 'footstep' | 'clink' | 'swell' | 'soft-chime'): Float32Array {
  const duration = name === 'footstep' ? 0.35 : name === 'swell' ? 0.55 : 0.7;
  const pcm = new Float32Array(Math.round(SFX_RATE * duration));
  let seed = 37;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / SFX_RATE;
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    const noise = (seed >>> 0) / 0xffffffff * 2 - 1;
    if (name === 'footstep') pcm[i] = (Math.sin(2 * Math.PI * (90 - 25 * t) * t) * 0.58 + noise * 0.12) * Math.exp(-t * 18) * Math.min(1, t * 300);
    else if (name === 'clink') pcm[i] = (Math.sin(2 * Math.PI * 1350 * t) + 0.55 * Math.sin(2 * Math.PI * 2080 * t)) * 0.36 * Math.exp(-t * 7) * Math.min(1, t * 500);
    else if (name === 'swell') pcm[i] = noise * 0.13 * Math.sin(Math.PI * t / duration) ** 2;
    else pcm[i] = (Math.sin(2 * Math.PI * 660 * t) + 0.3 * Math.sin(2 * Math.PI * 990 * t)) * 0.18 * Math.exp(-t * 6) * Math.min(1, t * 200);
  }
  return pcm;
}

/** Convert once per unique effect; tiny WAVs are serializable by preview and web renderer. */
export function studioSfxSources(names: readonly StudioSfxName[]): Partial<Record<StudioSfxName, { src: string; durationSec: number }>> {
  const result: Partial<Record<StudioSfxName, { src: string; durationSec: number }>> = {};
  for (const name of new Set(names)) {
    const pcm = name === 'footstep' || name === 'clink' || name === 'swell' || name === 'soft-chime' ? additional(name) : synth(name);
    const bytes = toWav(pcm);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    result[name] = { src: `data:audio/wav;base64,${btoa(binary)}`, durationSec: pcm.length / SFX_RATE };
  }
  return result;
}
