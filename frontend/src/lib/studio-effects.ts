/** Optional effects attached to a numbered narration frame, never to the source media. */
export type StickAction = 'gesture' | 'toast' | 'walk';
export interface StickSelection { frame: number; action: StickAction; side: 'left' | 'right'; }
export type StudioSfxName = 'whoosh' | 'boom' | 'heartbeat' | 'footstep' | 'clink' | 'swell' | 'soft-chime';
export interface StudioSfxCue { frame: number; name: StudioSfxName; offsetSec: number; volume: number }
export interface StudioSfxTrack { src: string; startSec: number; durationSec: number; volume: number }
export const STUDIO_SFX_NAMES: StudioSfxName[] = ['whoosh', 'boom', 'heartbeat', 'footstep', 'clink', 'swell', 'soft-chime'];

export function applyStickFigures<T extends { num: number }>(frames: T[], selections: readonly StickSelection[]): Array<T & { stick?: StickSelection }> {
  const valid = new Map(selections.filter(s => Number.isSafeInteger(s.frame) && s.frame > 0 && ['gesture', 'toast', 'walk'].includes(s.action) && ['left', 'right'].includes(s.side)).map(s => [s.frame, s]));
  return frames.map(f => valid.has(f.num) ? { ...f, stick: valid.get(f.num) } : { ...f });
}

/** Hide the removed hand-gesture overlay in new renders without deleting saved selections. */
export function retainedStudioFigures(selections: readonly StickSelection[]): StickSelection[] {
  return selections.filter(selection => selection.action !== 'gesture');
}

/**
 * A conservative, deterministic soundtrack plan made at render time.  Existing
 * user cues take priority on their frames and are never altered or duplicated.
 * The keyword matching is a rough hint, not semantic understanding.
 */
export function automaticStudioCues<T extends { num: number; durationSec: number; prompt?: string; voiceText?: string; sceneNum?: number }>(frames: readonly T[], saved: readonly StudioSfxCue[]): StudioSfxCue[] {
  const byNum = new Map(frames.map(frame => [frame.num, frame]));
  // Stale legacy cues remain stored, but cannot prevent a new montage.
  const playable = saved.filter(cue => {
    const frame = byNum.get(cue.frame);
    return !!frame && STUDIO_SFX_NAMES.includes(cue.name) && Number.isFinite(frame.durationSec) && frame.durationSec > 0 && Number.isFinite(cue.offsetSec) && cue.offsetSec >= 0 && cue.offsetSec < frame.durationSec && Number.isFinite(cue.volume) && cue.volume >= 0 && cue.volume <= 1;
  });
  const occupied = new Set(playable.map(cue => cue.frame));
  const neutral: StudioSfxName[] = ['swell', 'whoosh', 'soft-chime'];
  const generated: StudioSfxCue[] = [];
  let previous: StudioSfxName | undefined;
  for (let index = 0; index < frames.length; index++) {
    const frame = frames[index]!;
    if (occupied.has(frame.num)) { previous = playable.find(cue => cue.frame === frame.num)?.name; continue; }
    if (!Number.isSafeInteger(frame.num) || frame.num <= 0 || !Number.isFinite(frame.durationSec) || frame.durationSec <= 0) continue;
    // When the same narration is repeated across a whole part, it is not
    // frame-level timing; don't use it to invent a matching sound per image.
    const repeated = frame.voiceText && frames.some((other, n) => n !== index && other.sceneNum === frame.sceneNum && other.voiceText === frame.voiceText);
    const text = `${frame.prompt ?? ''} ${repeated ? '' : frame.voiceText ?? ''}`.toLowerCase();
    let name: StudioSfxName | undefined;
    if (/\b(?:footsteps?|walking|walks|walked|running|runs|steps)\b|qadam|yurmoqda|пешком|шаги/i.test(text)) name = 'footstep';
    else if (/\b(?:clink|clinking|toast(?:ing)?|glasses clink|glass clinks)\b|qadah.*(?:ur|jarang)|бокал.*звен/i.test(text)) name = 'clink';
    else if (/\b(?:heartbeat|heart beats|heart pounding|pulse racing)\b|yurak ur|сердцебиен/i.test(text)) name = 'heartbeat';
    else if (/\b(?:explosion|explodes|exploded|thunder|crash|collides)\b|portlash|взрыв/i.test(text)) name = 'boom';
    if (!name || name === previous) {
      name = neutral[index % neutral.length]!;
      if (name === previous) name = neutral[(index + 1) % neutral.length]!;
    }
    generated.push({ frame: frame.num, name, offsetSec: 0, volume: name === 'boom' || name === 'heartbeat' ? 0.06 : 0.1 });
    previous = name;
  }
  return [...playable, ...generated];
}

/** Absolute, bounded cues follow the original narration timeline, including under intro clips. */
export function planStudioSfx<T extends { num: number; startSec: number; durationSec: number }>(frames: readonly T[], cues: readonly StudioSfxCue[], sources: Partial<Record<StudioSfxName, { src: string; durationSec: number }>>): StudioSfxTrack[] {
  const byNum = new Map(frames.map(frame => [frame.num, frame]));
  return cues.map(cue => {
    const frame = byNum.get(cue.frame), source = sources[cue.name];
    if (!frame || !source || !Number.isFinite(cue.offsetSec) || cue.offsetSec < 0 || cue.offsetSec >= frame.durationSec || !Number.isFinite(cue.volume) || cue.volume < 0 || cue.volume > 1) throw new Error(`Ovoz effekti uchun #${cue.frame} kadr, vaqt yoki ovoz balandligini tekshiring.`);
    return { src: source.src, startSec: frame.startSec + cue.offsetSec, durationSec: Math.min(source.durationSec, frame.durationSec - cue.offsetSec), volume: cue.volume };
  });
}

/** Time-based keyframes: the arm, hand and glass really move, independently of the background. */
export function stickPose(action: StickAction, timeSec: number): { arm: number; leg: number; bob: number } {
  const t = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
  if (action === 'toast') return { arm: -70 * Math.min(1, t / 0.8), leg: 0, bob: Math.sin(t * 2) * 1.2 };
  if (action === 'walk') return { arm: Math.sin(t * 7) * 32, leg: Math.sin(t * 7) * 28, bob: Math.abs(Math.sin(t * 7)) * -3 };
  return { arm: -35 + 25 * Math.sin(t * 3), leg: 0, bob: Math.sin(t * 2) * 1.5 };
}

/** A user-supplied animation clip is separate from the saved image it temporarily covers. */
export interface StudioMotionClip { frame: number; src: string; durationSec: number }
export function applyMotionClips<T extends { num: number; durationSec: number; src?: string | null }>(frames: T[], clips: readonly StudioMotionClip[]): Array<T & { playbackRate?: number; motion?: undefined }> {
  const byFrame = new Map(clips.map(c => [c.frame, c]));
  return frames.map(frame => {
    const clip = byFrame.get(frame.num);
    if (!clip) return { ...frame };
    const rate = clip.durationSec / frame.durationSec;
    if (!/^data:video\/(mp4|webm);base64,/i.test(clip.src) || !Number.isFinite(rate) || rate < 0.5 || rate > 2) throw new Error(`#${frame.num} video uzunligi kadrga mos emas. Kadr vaqtining 0,5–2 baravariga teng klip tanlang.`);
    return { ...frame, src: clip.src, playbackRate: rate, motion: undefined };
  });
}
