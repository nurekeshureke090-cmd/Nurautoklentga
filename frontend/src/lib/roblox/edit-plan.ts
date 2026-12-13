/**
 * Automatic gameplay edit, in the style of Roblox YouTube channels.
 *
 * Pure functions (no DOM) so they can be unit-tested:
 * signals from the uploaded recording (audio loudness, picture motion, speech,
 * AI highlights) → jump cuts of dead time, punch-in zooms on loud/epic moments,
 * camera shake on the biggest hits, pop-up reaction text and word captions.
 */

export const SIGNAL_STEP = 0.5; // seconds per energy / motion window

export interface SpeechSegment { start: number; end: number; text: string }
export interface Highlight { t: number; label: string; kind?: 'funny' | 'epic' | 'fail' | 'win' | 'scary' }

export interface EditSignals {
  durationSec: number;
  /** Loudness per SIGNAL_STEP window, any scale. */
  energy: number[];
  /** Picture change per SIGNAL_STEP window, any scale. */
  motion: number[];
  /** Spoken words to keep (user's own commentary) — never cut inside these. */
  speech?: SpeechSegment[];
  highlights?: Highlight[];
}

export interface EditOptions {
  /** Cut runs of dead time at least this long (seconds). */
  minDeadSec?: number;
  /** Keep this much on each side of a cut. */
  padSec?: number;
  /** Stop cutting once the edit is this short relative to the source (0..1). */
  minKeepRatio?: number;
}

export interface Clip { srcStart: number; srcEnd: number; outStart: number }
export interface Zoom { outTime: number; holdSec: number; scale: number }
export interface Shake { outTime: number; durSec: number }
export interface Popup { outTime: number; durSec: number; text: string; color: string }
export interface Caption { outStart: number; outEnd: number; text: string }
/** Overlay animation drawn in code (no stock clips): see RobloxComposition. */
export type EffectKind = 'explosion' | 'fail' | 'laugh' | 'victory' | 'scary';
export interface Effect { outTime: number; durSec: number; kind: EffectKind }
export type SfxName = 'boom' | 'whoosh' | 'airhorn' | 'sadTrombone' | 'heartbeat' | 'victory' | 'scratch';
export interface SfxCue { outTime: number; name: SfxName }

/** Which overlay + meme sound fits each highlight kind. */
export const EFFECT_FOR: Record<NonNullable<Highlight['kind']>, { kind: EffectKind; sfx: SfxName[]; durSec: number }> = {
  epic: { kind: 'explosion', sfx: ['boom'], durSec: 1.4 },
  fail: { kind: 'fail', sfx: ['scratch', 'sadTrombone'], durSec: 2.6 },
  funny: { kind: 'laugh', sfx: ['boom'], durSec: 1.8 },
  win: { kind: 'victory', sfx: ['airhorn', 'victory'], durSec: 2 },
  scary: { kind: 'scary', sfx: ['heartbeat'], durSec: 1.5 },
};

export interface EditPlan {
  clips: Clip[];
  zooms: Zoom[];
  shakes: Shake[];
  popups: Popup[];
  captions: Caption[];
  effects: Effect[];
  sfx: SfxCue[];
  totalSec: number;
  removedSec: number;
}

const POPUP_COLORS = ['#FFE14D', '#5CFF7A', '#FF5C5C', '#5CC8FF', '#FF8AF0'];
const GENERIC_POPUPS = ['NO WAY!', 'LET’S GO!', 'WHAT?!', 'BRUH 💀', 'TOO EASY 😎', 'OOPS!', 'CLUTCH!', 'HOW?!'];

function percentile(values: number[], p: number): number {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))]!;
}

/** Scale to 0..1 by the 90th percentile so one explosion does not flatten everything else. */
export function normalize(values: number[]): number[] {
  const top = percentile(values, 0.9) || Math.max(0, ...values) || 1;
  return values.map((v) => (Number.isFinite(v) ? Math.min(1.5, Math.max(0, v / top)) : 0));
}

/** Source ranges that are kept after removing long quiet + still runs. */
export function keptRanges(signals: EditSignals, options: EditOptions = {}): Array<[number, number]> {
  const minDead = options.minDeadSec ?? 2.5;
  const pad = options.padSec ?? 0.35;
  const minKeep = options.minKeepRatio ?? 0.45;
  const dur = Math.max(0, signals.durationSec);
  const n = Math.ceil(dur / SIGNAL_STEP);
  if (n === 0) return [];
  const e = normalize(signals.energy);
  const m = normalize(signals.motion);
  const speech = signals.speech ?? [];
  const hot = new Set((signals.highlights ?? []).map((h) => Math.floor(h.t / SIGNAL_STEP)));
  const dead: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = i * SIGNAL_STEP, t1 = t0 + SIGNAL_STEP;
    const talking = speech.some((s) => s.start < t1 + 0.3 && s.end > t0 - 0.3);
    const score = 0.55 * (m[i] ?? 0) + 0.45 * (e[i] ?? 0);
    dead.push(!talking && !hot.has(i) && score < 0.16);
  }
  // Candidate cuts: dead runs ≥ minDead, longest first, until minKeep is reached.
  const runs: Array<[number, number]> = [];
  for (let i = 0; i < n;) {
    if (!dead[i]) { i++; continue; }
    let j = i;
    while (j < n && dead[j]) j++;
    const start = i * SIGNAL_STEP, end = Math.min(dur, j * SIGNAL_STEP);
    if (end - start >= minDead && start > 0.5) runs.push([start + pad, end - pad]);
    i = j;
  }
  runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  const cuts: Array<[number, number]> = [];
  let removed = 0;
  for (const r of runs) {
    if (dur - removed - (r[1] - r[0]) < dur * minKeep) break;
    cuts.push(r); removed += r[1] - r[0];
  }
  cuts.sort((a, b) => a[0] - b[0]);
  const kept: Array<[number, number]> = [];
  let cursor = 0;
  for (const [a, b] of cuts) { if (a > cursor) kept.push([cursor, a]); cursor = b; }
  if (cursor < dur) kept.push([cursor, dur]);
  return kept.filter(([a, b]) => b - a > 0.05);
}

/** Map a source time to output time; null when that moment was cut. */
export function srcToOut(clips: Clip[], t: number): number | null {
  for (const c of clips) if (t >= c.srcStart && t <= c.srcEnd) return c.outStart + (t - c.srcStart);
  return null;
}

/** Split speech into short caption chunks (≤ maxWords), timed by word share. */
export function captionChunks(segments: SpeechSegment[], maxWords = 4): SpeechSegment[] {
  const out: SpeechSegment[] = [];
  for (const s of segments) {
    const words = s.text.trim().split(/\s+/).filter(Boolean);
    if (!words.length || !(s.end > s.start)) continue;
    const per = (s.end - s.start) / words.length;
    for (let i = 0; i < words.length; i += maxWords) {
      const slice = words.slice(i, i + maxWords);
      out.push({ start: s.start + i * per, end: s.start + (i + slice.length) * per, text: slice.join(' ') });
    }
  }
  return out;
}

export function buildEditPlan(signals: EditSignals, options: EditOptions = {}): EditPlan {
  const ranges = keptRanges(signals, options);
  const clips: Clip[] = [];
  let out = 0;
  for (const [a, b] of ranges) { clips.push({ srcStart: a, srcEnd: b, outStart: out }); out += b - a; }
  const totalSec = out;

  const e = normalize(signals.energy);
  const hi = Math.max(0.95, percentile(e, 0.95));
  const top = Math.max(1.1, percentile(e, 0.985));
  const zooms: Zoom[] = [];
  const shakes: Shake[] = [];
  const popups: Popup[] = [];
  const effects: Effect[] = [];
  const sfx: SfxCue[] = [];
  const busy = (t: number, gap: number) => zooms.some((z) => Math.abs(z.outTime - t) < gap);
  const addEffect = (t: number, kind: NonNullable<Highlight['kind']>) => {
    if (effects.some((e) => Math.abs(e.outTime - t) < 5) || t > totalSec - 0.8) return;
    const f = EFFECT_FOR[kind];
    effects.push({ outTime: t, durSec: Math.min(f.durSec, totalSec - t), kind: f.kind });
    f.sfx.forEach((name, i) => sfx.push({ outTime: t + (name === 'sadTrombone' ? 0.35 : i * 0.05), name }));
  };

  // AI highlights first: they know what is actually happening on screen.
  (signals.highlights ?? []).slice().sort((a, b) => a.t - b.t).forEach((h, i) => {
    const t = srcToOut(clips, h.t);
    if (t === null || t > totalSec - 1) return;
    if (!busy(t, 3)) zooms.push({ outTime: t, holdSec: 1.4, scale: 1.35 });
    if (h.label.trim()) popups.push({ outTime: t + 0.1, durSec: 1.6, text: h.label.trim().slice(0, 24).toUpperCase(), color: POPUP_COLORS[i % POPUP_COLORS.length]! });
    if (h.kind === 'epic' || h.kind === 'fail' || h.kind === 'scary') shakes.push({ outTime: t, durSec: 0.45 });
    addEffect(t, h.kind ?? 'funny');
  });

  // Loud local peaks (screams, explosions, wins) → punch-in.
  // Loudest first, so a small bump never blocks the real explosion next to it.
  let generic = 0;
  const peaks: number[] = [];
  for (let i = 1; i < e.length - 1; i++) if (e[i]! >= hi && e[i]! >= e[i - 1]! && e[i]! >= e[i + 1]!) peaks.push(i);
  peaks.sort((a, b) => e[b]! - e[a]!);
  for (const i of peaks) {
    const v = e[i]!;
    const t = srcToOut(clips, i * SIGNAL_STEP);
    if (t === null || t < 2 || t > totalSec - 1.5 || busy(t, 6)) continue;
    zooms.push({ outTime: t, holdSec: 1.1, scale: 1.25 });
    if (v >= top) {
      shakes.push({ outTime: t, durSec: 0.4 });
      addEffect(t, 'epic');
      if (!popups.some((p) => Math.abs(p.outTime - t) < 4)) {
        popups.push({ outTime: t + 0.1, durSec: 1.3, text: GENERIC_POPUPS[generic % GENERIC_POPUPS.length]!, color: POPUP_COLORS[generic % POPUP_COLORS.length]! });
        generic++;
      }
    }
  }
  // Whoosh on jump cuts (not on top of another sound, at most one per 4 s).
  for (const c of clips.slice(1)) {
    if (sfx.some((x) => Math.abs(x.outTime - c.outStart) < 4)) continue;
    sfx.push({ outTime: Math.max(0, c.outStart - 0.2), name: 'whoosh' });
  }
  effects.sort((a, b) => a.outTime - b.outTime);
  sfx.sort((a, b) => a.outTime - b.outTime);
  zooms.sort((a, b) => a.outTime - b.outTime);
  shakes.sort((a, b) => a.outTime - b.outTime);
  popups.sort((a, b) => a.outTime - b.outTime);

  const captions: Caption[] = [];
  for (const c of captionChunks(signals.speech ?? [])) {
    const a = srcToOut(clips, c.start), b = srcToOut(clips, c.end);
    if (a === null || b === null || b <= a) continue;
    captions.push({ outStart: a, outEnd: b, text: c.text });
  }

  return { clips, zooms, shakes, popups, captions, effects, sfx, totalSec, removedSec: Math.max(0, signals.durationSec - totalSec) };
}

export interface CommentaryLine { t: number; text: string }
export interface PlacedVoice { outStart: number; durSec: number; text: string }

/**
 * Place generated commentary blocks on the edited timeline without overlaps.
 * `t` is source time; a block whose moment was cut moves to the next kept moment.
 */
export function placeCommentary(clips: Clip[], totalSec: number, blocks: Array<{ t: number; durSec: number; text: string }>): PlacedVoice[] {
  const placed: PlacedVoice[] = [];
  let free = 0;
  for (const b of blocks.slice().sort((x, y) => x.t - y.t)) {
    let at = srcToOut(clips, b.t);
    if (at === null) {
      const next = clips.find((c) => c.srcStart >= b.t);
      if (!next) continue;
      at = next.outStart;
    }
    const start = Math.max(at, free);
    if (start + Math.min(b.durSec, 1) > totalSec) continue;
    placed.push({ outStart: start, durSec: b.durSec, text: b.text });
    free = start + b.durSec + 0.2;
  }
  return placed;
}

/** Group lines that are close together into one TTS request (fewer requests = fewer free-tier limits). */
export function groupCommentary(lines: CommentaryLine[], maxGapSec = 2.5, maxChars = 420): Array<{ t: number; text: string }> {
  const sorted = lines.filter((l) => l.text.trim()).slice().sort((a, b) => a.t - b.t);
  const groups: Array<{ t: number; text: string; last: number }> = [];
  for (const l of sorted) {
    const g = groups[groups.length - 1];
    const estimated = g ? g.t + g.text.split(/\s+/).length / 2.8 : 0;
    if (g && l.t - Math.max(g.last, estimated) <= maxGapSec && g.text.length + l.text.length < maxChars) {
      g.text = `${g.text} ${l.text.trim()}`; g.last = l.t;
    } else groups.push({ t: l.t, text: l.text.trim(), last: l.t });
  }
  return groups.map(({ t, text }) => ({ t, text }));
}
