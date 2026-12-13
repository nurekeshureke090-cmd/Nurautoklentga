/**
 * "Archival film" documentary look: Ken Burns pan/zoom on stills, a light
 * warm grade that KEEPS the picture in full colour, light flicker, grain, dust and
 * scratches, vignette. Everything is a pure function of the frame number
 * (via @remotion/noise), so the preview and the MP4 export are identical.
 * Only CSS that @remotion/web-renderer supports is used (transform, filter,
 * radial-gradient, mix-blend-mode, Img with SVG).
 */
import { noise2D } from '@remotion/noise';

export type FilmLook = 'archival-film';

const KEN_BURNS = [
  { from: [0, 0, 1.06], to: [-3, -1.5, 1.16] },
  { from: [-2.5, 1, 1.16], to: [2.5, -1, 1.08] },
  { from: [2, 1.5, 1.08], to: [-2, 0, 1.18] },
  { from: [0, -2, 1.18], to: [0, 1.5, 1.07] },
] as const;

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Slow pan + zoom; direction alternates by shot index so cuts feel varied. */
export function kenBurns(frame: number, durationInFrames: number, index: number): string {
  const move = KEN_BURNS[((index % KEN_BURNS.length) + KEN_BURNS.length) % KEN_BURNS.length] ?? KEN_BURNS[0];
  const t = ease(clamp01(frame / Math.max(1, durationInFrames - 1)));
  const lerp = (i: 0 | 1 | 2) => move.from[i] + (move.to[i] - move.from[i]) * t;
  const x = lerp(0), y = lerp(1), s = lerp(2);
  // Tiny camera drift, like a rostrum camera on an old documentary.
  const dx = noise2D('drift-x', index, frame / 90) * 0.35;
  const dy = noise2D('drift-y', index, frame / 90) * 0.35;
  return `translate(${(x + dx).toFixed(3)}%, ${(y + dy).toFixed(3)}%) scale(${s.toFixed(4)})`;
}

/**
 * Light warm grade with a subtle projector flicker. It must keep the image in
 * full colour: the old sepia(0.5) + saturate(0.78) grade, stacked on Flow
 * images that were already prompted "sepia", turned whole videos grey-brown,
 * and grey frames get skipped in the feed.
 */
export function filmGrade(frame: number): string {
  const flicker = 1 + noise2D('flicker', frame / 2.5, 0) * 0.03;
  return `sepia(0.08) saturate(1.12) contrast(1.06) brightness(${flicker.toFixed(3)})`;
}

/** Grain strength: visible texture without washing the colours out. */
export const GRAIN_OPACITY = 0.1;

/** Projector gate weave: the whole picture jitters by a pixel or two. */
export function gateWeave(frame: number): string {
  const x = noise2D('weave-x', frame / 3, 0) * 1.6;
  const y = noise2D('weave-y', 0, frame / 3) * 2.2;
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
}

/** Frames the next shot fades in over the previous one (film dissolve). */
export const FILM_DISSOLVE_FRAMES = 12;

/**
 * Opacity of a shot with a film dissolve: it fades in over `fadeIn` frames
 * (on top of the previous shot, which keeps playing underneath) and only fades
 * out to black when nothing follows it (`fadeOut`).
 */
export function dissolveOpacity(frame: number, durationInFrames: number, fadeIn: number, fadeOut: number): number {
  const inPart = fadeIn > 0 ? clamp01(frame / fadeIn) : 1;
  const outPart = fadeOut > 0 ? clamp01((durationInFrames - frame) / fadeOut) : 1;
  return Math.min(inPart, outPart);
}

/** A short projector light burn on some cuts (every 4th shot). */
export function cutFlash(frame: number, index: number): number {
  if (index === 0 || index % 4 !== 0 || frame > 6) return 0;
  return 0.32 * (1 - frame / 6);
}

/** Grain texture offset jumps every frame so the grain "boils" like film. */
export function grainOffset(frame: number): { x: number; y: number } {
  return { x: Math.round(noise2D('gx', frame, 0) * 60), y: Math.round(noise2D('gy', 0, frame) * 60) };
}

/** 0–2 thin vertical scratches; positions and visibility vary per frame. */
export function scratches(frame: number): Array<{ left: number; opacity: number }> {
  const out: Array<{ left: number; opacity: number }> = [];
  for (let i = 0; i < 2; i++) {
    const on = noise2D(`scratch-on-${i}`, frame / 4, i * 10);
    if (on > 0.35) out.push({ left: 50 + noise2D(`scratch-x-${i}`, frame / 30, i) * 45, opacity: Math.min(0.55, (on - 0.35) * 1.6) });
  }
  return out;
}

/** A few dust specks that pop for single frames. */
export function dust(frame: number): Array<{ left: number; top: number; size: number }> {
  const out: Array<{ left: number; top: number; size: number }> = [];
  for (let i = 0; i < 4; i++) {
    if (noise2D(`dust-on-${i}`, frame * 0.9, i * 7) > 0.55) {
      out.push({ left: 50 + noise2D(`dust-x-${i}`, frame, i) * 48, top: 50 + noise2D(`dust-y-${i}`, i, frame) * 48, size: 2 + Math.abs(noise2D(`dust-s-${i}`, frame, frame)) * 4 });
    }
  }
  return out;
}

/** Static fractal-noise tile, rasterised by the browser as an image. */
export const GRAIN_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>',
  );

export const VIGNETTE = 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.32) 100%)';

export function applyFilmLook<T extends object>(frames: T[], look: FilmLook | undefined): Array<T & { look?: FilmLook }> {
  return look ? frames.map((frame) => ({ ...frame, look })) : frames.map((frame) => ({ ...frame }));
}

/**
 * Studio montage look: the archival film VFX is on for every documentary
 * niche unless the user switched it off; 2D animation stays clean by default.
 */
export function filmLookForNiche(niche: string | undefined, enabled?: boolean): FilmLook | undefined {
  const on = enabled ?? niche !== 'vault_verse';
  return on ? 'archival-film' : undefined;
}
