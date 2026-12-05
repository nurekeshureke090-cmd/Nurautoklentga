/** A user-chosen picture-in-picture; these are timeline positions, not external media URLs. */
export interface CinematicCardSelection {
  target: number;
  source: number;
  side: 'left' | 'right';
  style: 'light' | 'neon';
}
export interface CinematicCard {
  src: string;
  side: CinematicCardSelection['side'];
  style: CinematicCardSelection['style'];
}

/** Add overlays without changing the media, ordering, timing or existing motion. */
export function applyCinematicCards<T extends { num: number; src?: string | null }>(frames: T[], selections: readonly CinematicCardSelection[]): Array<T & { card?: CinematicCard }> {
  const byNum = new Map(frames.map(frame => [frame.num, frame]));
  const cards = new Map<number, CinematicCard>();
  for (const selection of selections) {
    const source = byNum.get(selection.source)?.src;
    if (!Number.isSafeInteger(selection.target) || !Number.isSafeInteger(selection.source) || !byNum.has(selection.target) || !source || /^(?:data:video\/)/i.test(source) || source.includes('/storage/videos/') || !['left', 'right'].includes(selection.side) || !['light', 'neon'].includes(selection.style)) continue;
    cards.set(selection.target, { src: source, side: selection.side, style: selection.style });
  }
  return frames.map(frame => cards.has(frame.num) ? { ...frame, card: cards.get(frame.num) } : { ...frame });
}

/** Relative to the shot; bounded and deterministic at any frame rate. */
export function cinematicCardMotion(frame: number, shotFrames: number, fps: number): { opacity: number; scale: number; offset: number; rotation: number } {
  const length = Math.max(1, shotFrames);
  const f = Math.max(0, Math.min(length - 1, frame));
  const enter = Math.min(Math.max(1, fps * 0.55), Math.max(1, length * 0.35));
  const t = Math.min(1, f / enter);
  const eased = 1 - Math.pow(1 - t, 3);
  const endFade = Math.max(1, Math.min(fps * 0.22, length * 0.2));
  const exit = Math.min(1, (length - 1 - f) / endFade);
  return { opacity: Math.min(eased, Math.max(0, exit)), scale: 0.72 + 0.28 * eased, offset: (1 - eased) * 8, rotation: (1 - eased) * 4 };
}
