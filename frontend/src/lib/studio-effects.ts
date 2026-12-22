/** Optional effects attached to a numbered narration frame, never to the source media. */
export type StickAction = 'gesture' | 'toast' | 'walk';
export interface StickSelection { frame: number; action: StickAction; side: 'left' | 'right'; }
export type StudioSfxName = 'whoosh' | 'boom' | 'heartbeat' | 'footstep' | 'clink';
export interface StudioSfxCue { frame: number; name: StudioSfxName; offsetSec: number; volume: number }
export interface StudioSfxTrack { src: string; startSec: number; durationSec: number; volume: number }
export const STUDIO_SFX_NAMES: StudioSfxName[] = ['whoosh', 'boom', 'heartbeat', 'footstep', 'clink'];

export function applyStickFigures<T extends { num: number }>(frames: T[], selections: readonly StickSelection[]): Array<T & { stick?: StickSelection }> {
  const valid = new Map(selections.filter(s => Number.isSafeInteger(s.frame) && s.frame > 0 && ['gesture', 'toast', 'walk'].includes(s.action) && ['left', 'right'].includes(s.side)).map(s => [s.frame, s]));
  return frames.map(f => valid.has(f.num) ? { ...f, stick: valid.get(f.num) } : { ...f });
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
