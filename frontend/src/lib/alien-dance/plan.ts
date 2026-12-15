/**
 * Alien Dance: kids' "dancing aliens" videos made WITHOUT a video model.
 *
 * How the format works (worked out from a 3-minute reference video):
 *  - every alien is a set of still pose pictures (cut out, white sticker outline);
 *  - on the beat each alien snaps to another pose and hops (bounce + squash + sway),
 *    so still pictures read as dancing;
 *  - the background changes every ~30 s and the line-up rotates;
 *  - confetti, sparkles and a white flash on scene changes; a looping kids' beat.
 *
 * Everything here is pure (no DOM) so it can be unit-tested and used by the
 * Remotion composition frame by frame.
 */

export interface AlienColour {
  id: string;
  /** Uzbek label for the UI. */
  label: string;
  /** Colour words used in the Flow prompt. */
  prompt: string;
  /** Body colour for the code-drawn fallback alien. */
  hex: string;
}

export const ALIEN_COLOURS: AlienColour[] = [
  { id: 'red', label: 'Qizil', prompt: 'bright glossy red', hex: '#ee3530' },
  { id: 'orange', label: 'To‘q sariq', prompt: 'bright glossy orange', hex: '#ff8c1a' },
  { id: 'yellow', label: 'Sariq', prompt: 'bright glossy lemon yellow', hex: '#ffdb1f' },
  { id: 'green', label: 'Yashil', prompt: 'bright glossy lime green', hex: '#73d933' },
  { id: 'blue', label: 'Moviy', prompt: 'bright glossy sky blue', hex: '#33b8f2' },
  { id: 'purple', label: 'Binafsha', prompt: 'bright glossy purple', hex: '#9e4ce6' },
  { id: 'pink', label: 'Pushti', prompt: 'bright glossy hot pink', hex: '#fa5cb3' },
];

export interface DancePose {
  id: string;
  /** Words for the Flow prompt. */
  prompt: string;
  /** Joint angles for the code-drawn fallback alien (degrees). */
  rig: [number, number, number, number, number, number, number, number, number];
}

// rig: l_upper, l_lower, r_upper, r_lower, l_leg, l_knee, r_leg, r_knee, head_tilt
// arms: 0 = straight down, 90 = sideways, 170 = straight up
export const DANCE_POSES: DancePose[] = [
  { id: 'hands-up', prompt: 'both arms raised high above the head, happy cheering', rig: [160, 10, 160, 10, 8, 0, 8, 0, 0] },
  { id: 'hips', prompt: 'both hands on the hips, leaning to one side, cheeky smile', rig: [35, 60, 35, 60, 10, 0, 10, 0, -6] },
  { id: 'wave', prompt: 'waving one hand high, the other arm down, one knee bent outward', rig: [150, 40, 20, 10, 25, 30, 5, 0, 8] },
  { id: 'point-up', prompt: 'disco pose: one finger pointing up to the sky, other hand on the hip', rig: [165, 0, 35, 60, 8, 0, 20, 25, 0] },
  { id: 'arms-out', prompt: 'arms stretched out to both sides, elbows bent, wiggling', rig: [95, -60, 95, -60, 18, 10, 18, 10, 0] },
  { id: 'clap', prompt: 'clapping hands in front of the chest while lifting one leg', rig: [60, 110, 60, 110, 8, 0, 30, 60, 5] },
  { id: 'squat', prompt: 'funny low squat with knees wide apart and arms bent like a robot', rig: [45, -90, 45, -90, 35, 55, 35, 55, 0] },
  { id: 'kick', prompt: 'kicking one leg forward with arms swinging, dancing', rig: [130, 70, 10, 0, 5, 0, 40, 10, -5] },
  { id: 'head', prompt: 'one hand on top of the head, other arm up, silly dance', rig: [165, 0, 60, 120, 8, 0, 8, 0, 8] },
  { id: 'arms-crossed', prompt: 'arms crossed, standing proud, bopping head to the music', rig: [30, 130, 30, 130, 10, 0, 10, 0, -8] },
];

export type AlienAspect = '16:9' | '9:16';

export interface AlienDanceSettings {
  title: string;
  /** Alien colour ids in the cast. */
  cast: string[];
  /** How many poses each alien gets from Flow (and from the fallback rig). */
  posesPerAlien: number;
  /** Background scene count (Flow pictures or built-in). */
  sceneCount: number;
  /** Seconds per background (~30 s in the reference). */
  sceneSec: number;
  durationSec: number;
  /** Aliens on screen at once. */
  onScreen: number;
  bpm: number;
  aspect: AlienAspect;
  seed: number;
}

export const DEFAULT_ALIEN_SETTINGS: AlienDanceSettings = {
  title: 'Alien Dance Party',
  cast: ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'],
  posesPerAlien: 8,
  sceneCount: 6,
  sceneSec: 30,
  durationSec: 180,
  onScreen: 5,
  bpm: 120,
  aspect: '16:9',
  seed: 7,
};

export const BACKGROUND_PROMPTS = [
  'an empty alien desert planet at sunset: pink and orange sky, huge soft glowing sun on the horizon, flat red sandy ground with small pebbles in the foreground',
  'an empty bright green meadow under a big colourful rainbow, blue sky with fluffy clouds, giant lollipops at the sides',
  'an empty purple alien planet at night, starry sky, a big orange ringed planet and a small blue moon, flat lilac ground',
  'an empty candy land: pastel pink hills, ice-cream trees, cotton-candy clouds, flat pastel ground',
  'an empty disco stage on the moon: grey moon ground, Earth in the black starry sky, colourful disco lights from above',
  'an empty underwater sandy sea floor with coral, bubbles and soft blue light rays from above',
  'an empty snowy winter field with soft snow hills, pine trees and a pale blue sky with light snowfall',
  'an empty jungle clearing with big tropical leaves, colourful flowers and warm sunlight',
];

/** Small deterministic RNG (mulberry32) so preview and export always match. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface FlowPoseItem { id: string; prompt: string; kind: 'pose' | 'background'; alien?: string; pose?: string; scene?: number }

export function poseItemId(alien: string, pose: string): string { return `alien-${alien}-${pose}`; }
export function backgroundItemId(scene: number): string { return `bg-${String(scene + 1).padStart(2, '0')}`; }

export const ALIEN_FLOW_STYLE =
  'Cute glossy 3D cartoon render for a kids\' dance video, Pixar-like soft lighting, saturated happy colours, clean edges. ' +
  'Every character image: exactly ONE character, full body from the antenna tips to the toes, centred, small margin around it, on a PLAIN PURE WHITE background (#FFFFFF), no floor, no shadow, no props, no text. ' +
  'Every background image: an empty 16:9 landscape with NO characters and NO text.';

export const ALIEN_CHARACTER =
  'the same friendly cartoon alien character: slim body with long thin arms and legs, big round head, two large shiny googly eyes, wide open happy smile, two thin antennae with little balls on the tips, smooth glossy skin';

/** One Flow picture per (alien, pose) plus one per background, numbered in order. */
export function buildFlowItems(s: AlienDanceSettings): FlowPoseItem[] {
  const poses = DANCE_POSES.slice(0, Math.max(1, Math.min(DANCE_POSES.length, s.posesPerAlien)));
  const items: FlowPoseItem[] = [];
  for (const id of s.cast) {
    const c = ALIEN_COLOURS.find((x) => x.id === id);
    if (!c) continue;
    for (const p of poses) {
      items.push({ id: poseItemId(c.id, p.id), kind: 'pose', alien: c.id, pose: p.id,
        prompt: `${ALIEN_CHARACTER}, ${c.prompt} skin (the whole body is ${c.prompt}), ${p.prompt}. Plain pure white background, full body, nothing else in the picture.` });
    }
  }
  for (let i = 0; i < Math.min(s.sceneCount, BACKGROUND_PROMPTS.length); i++) {
    items.push({ id: backgroundItemId(i), kind: 'background', scene: i, prompt: `Background only: ${BACKGROUND_PROMPTS[i]}. No characters, no text, 16:9.` });
  }
  return items;
}

export const ALIEN_FLOW_HEADER =
  'Create the following images one by one for a kids\' dancing-aliens video. Keep their numbered order, one image per number, and do not combine them. The alien must look like the same character in every picture, only the colour and the pose change.';

// ------------------------------------------------------------------ timeline

export interface DanceScene { start: number; end: number; background: number; crew: string[] }

/** Backgrounds change every sceneSec; the line-up rotates so every alien gets screen time. */
export function buildScenes(s: AlienDanceSettings, backgroundCount: number): DanceScene[] {
  const cast = s.cast.length ? s.cast : DEFAULT_ALIEN_SETTINGS.cast;
  const onScreen = Math.max(1, Math.min(cast.length, s.onScreen));
  const sceneSec = Math.max(5, s.sceneSec);
  const n = Math.max(1, Math.ceil(s.durationSec / sceneSec));
  const rand = rng(s.seed * 31 + 5);
  const scenes: DanceScene[] = [];
  const bgOrder = shuffle(Array.from({ length: Math.max(1, backgroundCount) }, (_, i) => i), rand);
  for (let i = 0; i < n; i++) {
    const offset = (i * 2) % cast.length;
    const rotated = [...cast.slice(offset), ...cast.slice(0, offset)].slice(0, onScreen);
    scenes.push({
      start: i * sceneSec,
      end: Math.min(s.durationSec, (i + 1) * sceneSec),
      background: bgOrder[i % bgOrder.length]!,
      crew: i === 0 ? rotated : shuffle(rotated, rand),
    });
  }
  return scenes;
}

export function sceneAt(scenes: DanceScene[], t: number): DanceScene {
  return scenes.find((x) => t >= x.start && t < x.end) ?? scenes[scenes.length - 1]!;
}

function hash(str: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Bars of 4 beats; every 8th bar's first 2 beats are a "unison" move (everyone hits the same pose). */
export function isUnisonBeat(beat: number): boolean {
  return beat % 32 < 2 && beat >= 8;
}

/**
 * Which pose an alien holds on a given beat. Each alien has its own pose order and
 * its own tempo (a new pose every beat or every 2 beats), like the reference video,
 * so the line-up never moves like clones. Never repeats the same pose twice in a row.
 */
export function poseIndexAt(alien: string, beat: number, poseCount: number, seed: number): number {
  if (poseCount <= 1) return 0;
  if (isUnisonBeat(beat)) return (Math.floor(beat / 32) * 3) % poseCount;
  const h = hash(alien, seed);
  const every = h % 3 === 0 ? 2 : 1;
  const step = Math.floor((beat + (h % 7)) / every);
  const order = shuffle(Array.from({ length: poseCount }, (_, i) => i), rng(h));
  return order[step % poseCount]!;
}

export interface DanceMotion { poseIndex: number; y: number; scaleX: number; scaleY: number; rotate: number }

/**
 * Motion for one alien at time t (seconds): hop each beat, squash on landing,
 * gentle side-to-side rock. y is a fraction of the frame height (negative = up).
 */
export function danceMotion(alien: string, slot: number, t: number, bpm: number, poseCount: number, seed: number, beatOffset = 0): DanceMotion {
  const beatLen = 60 / Math.max(40, bpm);
  const bt = Math.max(0, t - beatOffset) / beatLen;
  const beat = Math.floor(bt);
  const phase = bt - beat;
  const h = hash(alien, seed);
  const offset = ((h % 5) / 5) * 0.25;
  const hop = Math.abs(Math.sin(Math.PI * (bt + offset)));
  const land = Math.max(0, 1 - phase * 4);
  const squash = 1 - 0.07 * land;
  return {
    poseIndex: poseIndexAt(alien, beat, poseCount, seed),
    y: -hop * 0.035,
    scaleX: 1 / Math.sqrt(squash),
    scaleY: squash,
    rotate: Math.sin((Math.PI * (bt + slot)) / 2) * 4,
  };
}

export interface Confetti { x: number; y: number; vy: number; sway: number; phase: number; size: number; colour: string; round: boolean }

export function makeConfetti(count: number, seed: number): Confetti[] {
  const rand = rng(seed + 99);
  return Array.from({ length: count }, () => ({
    x: rand(), y: rand(), vy: 0.06 + rand() * 0.12, sway: 0.01 + rand() * 0.025, phase: rand() * Math.PI * 2,
    size: 0.006 + rand() * 0.01, colour: ALIEN_COLOURS[Math.floor(rand() * ALIEN_COLOURS.length)]!.hex, round: rand() < 0.5,
  }));
}

/** Sparkles flash on every beat at new random spots (fraction coordinates). */
export function sparklesAt(t: number, bpm: number, count = 8, beatOffset = 0): Array<{ x: number; y: number; size: number; alpha: number }> {
  const beatLen = 60 / Math.max(40, bpm);
  const bt = Math.max(0, t - beatOffset) / beatLen;
  const beat = Math.floor(bt);
  const phase = bt - beat;
  const rand = rng(beat * 13 + 1);
  const alpha = Math.max(0, 1 - phase * 3);
  return Array.from({ length: count }, () => ({ x: rand(), y: rand() * 0.45, size: 0.012 + rand() * 0.018, alpha }));
}

export function alienSize(aspect: AlienAspect): { width: number; height: number } {
  return aspect === '9:16' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
}

/** Pick a BPM for uploaded music from an onset-strength envelope (frames per second = envRate). */
export function estimateBpm(envelope: ArrayLike<number>, envRate: number, min = 70, max = 160): number {
  const n = envelope.length;
  if (n < envRate * 4) return 120;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += envelope[i]!;
  mean /= n;
  const e = Float64Array.from({ length: n }, (_, i) => envelope[i]! - mean);
  let best = 0, bestLag = Math.round((envRate * 60) / 120);
  for (let lag = Math.floor((envRate * 60) / max); lag <= Math.ceil((envRate * 60) / min); lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += e[i]! * e[i - lag]!;
    if (s > best) { best = s; bestLag = lag; }
  }
  let bpm = (60 * envRate) / bestLag;
  while (bpm < min) bpm *= 2;
  while (bpm > max) bpm /= 2;
  return Math.round(bpm);
}

/**
 * Exact tempo (0.05 BPM steps around the rough estimate) and where the first beat
 * lands (seconds): the beat grid that collects the most onset strength. Keeps hops on
 * the drum hits of an uploaded track (e.g. the user's own Coffin Dance file) for the
 * whole song instead of drifting off-beat.
 */
export function fitBeatGrid(envelope: ArrayLike<number>, envRate: number, roughBpm: number): { bpm: number; offset: number } {
  let best = -1, bestBpm = roughBpm, bestPhase = 0;
  for (let bpm = roughBpm - 2; bpm <= roughBpm + 2.0001; bpm += 0.05) {
    const period = (60 * envRate) / bpm;
    for (let ph = 0; ph < period; ph += 0.5) {
      let s = 0;
      for (let k = ph; k < envelope.length; k += period) s += envelope[Math.round(k)] ?? 0;
      if (s > best) { best = s; bestBpm = bpm; bestPhase = ph; }
    }
  }
  return { bpm: Math.round(bestBpm * 100) / 100, offset: bestPhase / envRate };
}

/** First-beat offset for a known BPM. */
export function estimateBeatOffset(envelope: ArrayLike<number>, envRate: number, bpm: number): number {
  return fitBeatGrid(envelope, envRate, bpm).offset;
}
