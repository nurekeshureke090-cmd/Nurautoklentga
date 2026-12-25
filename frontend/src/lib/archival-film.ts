/**
 * "Archival film" documentary look: Ken Burns pan/zoom on stills, a light
 * warm grade that KEEPS the picture in full colour, light flicker, grain, dust and
 * scratches, vignette. Everything is a pure function of the frame number
 * (via @remotion/noise), so the preview and the MP4 export are identical.
 * Only CSS that @remotion/web-renderer supports is used (transform, filter,
 * radial-gradient, mix-blend-mode, Img with SVG).
 */
import { noise2D } from '@remotion/noise';

/** archival-film = old-film texture; explainer = clean cartoon history-channel look (no grain/scratches), with date labels. */
export type FilmLook = 'archival-film' | 'explainer';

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
 * Camera beats: one image per narration beat, but the picture must visibly
 * change every ~4 s (zoom in, zoom out, pan, tilt, punch-in on a detail) so a
 * 12 s beat never reads as a still slideshow. Each beat starts with a short
 * eased "punch" so the change lands like a cut without leaving the image.
 */
export const CAMERA_BEAT_SEC = 4;
const PUNCH_FRAMES = 8;

type Move = { from: readonly [number, number, number]; to: readonly [number, number, number] };
const BEAT_MOVES: readonly Move[] = [
  { from: [0, 0, 1.04], to: [0, 0, 1.16] }, // slow push in
  { from: [0, 0, 1.22], to: [0, 0, 1.08] }, // pull out
  { from: [4, 0, 1.15], to: [-4, 0, 1.15] }, // pan right to left
  { from: [-3, 2, 1.32], to: [-1, 1, 1.38] }, // punch-in on a detail (upper left)
  { from: [-4, 0, 1.15], to: [4, 0, 1.15] }, // pan left to right
  { from: [0, 3.5, 1.16], to: [0, -3.5, 1.16] }, // tilt up
  { from: [3, -2, 1.3], to: [1, -1, 1.4] }, // punch-in on a detail (lower right)
];

/** How many ~4 s camera beats a shot of `shotFrames` gets. */
export function cameraBeatCount(shotFrames: number, fps: number, beatSec = CAMERA_BEAT_SEC): number {
  return Math.max(1, Math.round(shotFrames / fps / beatSec));
}

/** Which camera beat `frame` is in, and the frame where that beat starts. */
export function cameraBeatAt(frame: number, shotFrames: number, fps: number, beatSec = CAMERA_BEAT_SEC): { beat: number; start: number; length: number; count: number } {
  const count = cameraBeatCount(shotFrames, fps, beatSec);
  const length = Math.max(1, shotFrames / count);
  const beat = Math.min(count - 1, Math.max(0, Math.floor(frame / length)));
  return { beat, start: Math.round(beat * length), length: Math.round(length), count };
}

/**
 * Transform for the image at `frame`: a different move on every ~4 s beat of
 * the shot, with a quick eased punch (scale overshoot) at each beat change.
 * Pure function of the frame, so preview and MP4 export match.
 */
export function cameraBeatMove(frame: number, shotFrames: number, fps: number, index: number): string {
  const { beat, start, length } = cameraBeatAt(Math.min(frame, shotFrames - 1), shotFrames, fps);
  const move: Move = BEAT_MOVES[(index * 3 + beat) % BEAT_MOVES.length] ?? { from: [0, 0, 1.1], to: [0, 0, 1.1] };
  const local = frame - start;
  const t = ease(clamp01(local / Math.max(1, length - 1)));
  const lerp = (i: 0 | 1 | 2) => move.from[i] + (move.to[i] - move.from[i]) * t;
  // Punch: the new beat starts 6 % tighter and settles in, like a snap zoom.
  const punch = beat > 0 && local < PUNCH_FRAMES ? 0.06 * (1 - ease(local / PUNCH_FRAMES)) : 0;
  const dx = noise2D('drift-x', index, frame / 90) * 0.3;
  const dy = noise2D('drift-y', index, frame / 90) * 0.3;
  return `translate(${(lerp(0) + dx).toFixed(3)}%, ${(lerp(1) + dy).toFixed(3)}%) scale(${(lerp(2) + punch).toFixed(4)})`;
}

/** Warm light pop on every other camera beat change inside a shot. */
export function beatFlash(frame: number, shotFrames: number, fps: number): number {
  const { beat, start } = cameraBeatAt(Math.min(frame, shotFrames - 1), shotFrames, fps);
  const local = frame - start;
  if (beat === 0 || beat % 2 === 1 || local > 5) return 0;
  return 0.22 * (1 - local / 5);
}

/**
 * Drifting embers / fire sparks over the whole picture (screen-blended
 * orange dots rising and flickering). Deterministic per frame.
 */
export function embers(frame: number, count = 18): Array<{ left: number; top: number; size: number; opacity: number }> {
  const out: Array<{ left: number; top: number; size: number; opacity: number }> = [];
  for (let i = 0; i < count; i++) {
    const speed = 0.06 + (noise2D('em-speed', i, 0) + 1) * 0.05; // % of height per frame
    const offset = (noise2D('em-off', i, 3) + 1) * 60;
    const top = 110 - ((frame * speed + offset) % 120);
    const left = (((noise2D('em-x0', i, 1) + 1) * 50) + noise2D('em-sway', i, frame / 60) * 4 + 100) % 100;
    const flicker = 0.55 + 0.45 * noise2D('em-fl', i, frame / 5);
    out.push({ left, top, size: 2 + (noise2D('em-size', i, 9) + 1) * 2.2, opacity: Math.max(0, Math.min(1, flicker)) * 0.85 });
  }
  return out;
}

export const EMBER_GLOW = 'radial-gradient(circle, rgba(255,214,140,1) 0%, rgba(255,140,40,0.85) 35%, rgba(255,90,20,0) 72%)';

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
  if (!on) return undefined;
  return niche === 'entire_history' ? 'explainer' : 'archival-film';
}

/**
 * On-screen date label for a beat, like history explainer channels show
 * ("1177 BC", "1982", "1200s"). Only real years/centuries from the narration.
 */
export function beatLabel(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const fullDate = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(1[0-9]{3}|20[0-9]{2})\b/i.exec(text);
  if (fullDate) return `${fullDate[1]} ${fullDate[2]}, ${fullDate[3]}`;
  const m = /\b(\d{3,4})(s)?\s*(BC|BCE|AD|CE)\b|\b(1[0-9]{3}|20[0-9]{2})(s)?\b|\b(\d{1,2})(?:st|nd|rd|th) century(?: (BC|BCE|AD|CE))?/i.exec(text);
  if (!m) return undefined;
  if (m[1]) return `${m[1]}${m[2] ?? ''} ${m[3]!.toUpperCase().replace('BCE', 'BC').replace('CE', 'AD')}`;
  if (m[4]) return `${m[4]}${m[5] ?? ''}`;
  return `${m[6]}${['', 'st', 'nd', 'rd'][Number(m[6]) % 10 > 3 || [11, 12, 13].includes(Number(m[6])) ? 0 : Number(m[6]) % 10] || 'th'} CENTURY${m[7] ? ` ${m[7].toUpperCase().replace('BCE', 'BC').replace('CE', 'AD')}` : ''}`;
}

/** Documentary looks: show a date badge when a beat names a new date/year. */
export function applyBeatLabels<T extends { voiceText?: string; look?: FilmLook }>(frames: T[]): Array<T & { label?: string }> {
  let last: string | undefined;
  return frames.map((frame) => {
    if (frame.look !== 'explainer' && frame.look !== 'archival-film') return frame;
    const label = beatLabel(frame.voiceText);
    if (!label || label === last) return frame;
    last = label;
    return { ...frame, label };
  });
}
