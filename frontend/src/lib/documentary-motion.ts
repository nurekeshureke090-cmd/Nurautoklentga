/**
 * A gentle perspective sweep on a flat photograph, NOT a reconstructed object
 * or a real 180-degree orbit. No image bytes or timing are modified.
 */
export type DocumentaryMotion = 'perspective-sweep';

export function perspectiveSweep(frame: number, durationInFrames: number): string {
  const denominator = Math.max(1, durationInFrames - 1);
  const t = Math.min(1, Math.max(0, frame / denominator));
  // Smoothstep eases both ends of the movement and is deterministic for export.
  const eased = t * t * (3 - 2 * t);
  const side = eased * 2 - 1;
  const x = (side * 1.1).toFixed(3);
  const angle = (side * -5).toFixed(3);
  return `perspective(2200px) translateX(${x}%) rotateY(${angle}deg) scale(1.2)`;
}

/** An opposing, blurred copy supplies an approximate background layer. */
export function perspectiveBackground(frame: number, durationInFrames: number): string {
  const t = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));
  const side = (t * t * (3 - 2 * t)) * 2 - 1;
  return `translateX(${(side * -0.8).toFixed(3)}%) scale(1.24)`;
}

/** Selection refers to timeline positions and is cleared when image order changes. */
export function applyDocumentaryMotion<T extends { num: number }>(frames: T[], selected: readonly number[]): Array<T & { motion?: DocumentaryMotion }> {
  const positions = new Set(selected.filter((n) => Number.isSafeInteger(n) && n > 0));
  return frames.map((frame) => positions.has(frame.num) ? { ...frame, motion: 'perspective-sweep' as const } : { ...frame });
}
