/**
 * Veo intro: only the first ~40 seconds of a documentary use Veo video clips
 * (the hook decides whether viewers stay); everything after stays one image
 * per narration beat. Veo costs Flow credits, so the site never sends a Veo
 * request without asking the user each time; if they decline or have no
 * credits, the intro simply keeps its images.
 */

export const VEO_INTRO_SEC = 40;
export const VEO_CLIP_SEC = 8;

const REALISTIC_VEO = 'Cinematic documentary video shot, smooth slow camera movement, rich full natural colour, photorealistic';
const CARTOON_VEO = '2D animated cartoon in the style of an educational history YouTube channel, bold black outlines, flat vibrant colours, expressive cartoon characters with comic exaggerated reactions, smooth camera glide';

/** Veo look follows the niche's image style so the intro matches the rest of the video. */
export function veoStyleForNiche(niche: string | undefined): string {
  if (niche === 'vault_verse') return 'Original 2D stick-figure animation, simple round heads, thin black stick limbs, expressive faces, bold outlines and flat colours. Animate the character performing the described action with coherent moving arms, hands and props, no photorealism or copied characters';
  return niche === 'entire_history' ? CARTOON_VEO : REALISTIC_VEO;
}

export interface IntroClip { src: string; durationSec: number }

type Frame = { startSec: number; durationSec: number; voiceText?: string; prompt?: string; num: number };

/** Where the intro ends: the shot boundary closest to ~40 s (never mid-shot). */
export function introEndSec<T extends Frame>(frames: T[], target = VEO_INTRO_SEC): number {
  let best = 0;
  for (const f of frames) {
    const end = f.startSec + f.durationSec;
    if (Math.abs(end - target) < Math.abs(best - target)) best = end;
  }
  return best;
}

/** How many 8 s Veo clips cover the intro. */
export function introClipCount(introSec: number): number {
  return introSec > 0 ? Math.max(1, Math.round(introSec / VEO_CLIP_SEC)) : 0;
}

/**
 * One Veo prompt per intro clip, built from the narration and shot prompts
 * that play during that clip's slot, so the video matches what is said.
 */
export function veoIntroPrompts<T extends Frame>(frames: T[], title?: string, target = VEO_INTRO_SEC, style = REALISTIC_VEO): string[] {
  const end = introEndSec(frames, target);
  const count = introClipCount(end);
  const slot = end / Math.max(1, count);
  const prompts: string[] = [];
  for (let i = 0; i < count; i++) {
    const a = i * slot, b = (i + 1) * slot;
    const inSlot = frames.filter((f) => f.startSec < b && f.startSec + f.durationSec > a);
    const visual = inSlot.map((f) => (f.prompt || '').replace(/^#\d+\s*/, '').trim()).filter(Boolean)[0] ?? '';
    const said = inSlot.map((f) => (f.voiceText || '').trim()).filter(Boolean).join(' ').slice(0, 260);
    prompts.push([
      `${style}, ${VEO_CLIP_SEC} seconds, 16:9, no text, no captions, no watermark.`,
      title ? `Film: "${title}".` : '',
      visual ? `Scene: ${visual}` : '',
      said ? `Narration at this moment: "${said}"` : '',
    ].filter(Boolean).join(' '));
  }
  return prompts;
}

/**
 * Put uploaded/generated Veo clips over the intro: shots that start inside
 * the intro are replaced by the clips (evenly split, sped up or slowed down
 * to fit their slot); the rest of the timeline is unchanged.
 */
export function placeIntroClips<T extends Frame>(frames: T[], clips: IntroClip[], target = VEO_INTRO_SEC): Array<T | (T & { playbackRate: number })> {
  const usable = clips.filter((c) => c.src && c.durationSec > 0);
  if (!usable.length || !frames.length) return frames;
  const end = introEndSec(frames, target);
  if (end <= 0) return frames;
  const slot = end / usable.length;
  const template = frames[0]!;
  const intro = usable.map((clip, i) => ({
    ...template,
    num: -(i + 1),
    src: clip.src,
    startSec: i * slot,
    durationSec: slot,
    voiceText: frames.filter((f) => f.startSec >= i * slot - 1e-6 && f.startSec < (i + 1) * slot).map((f) => f.voiceText ?? '').join(' '),
    // Keep the motion natural: never faster than 1.25x or slower than 0.6x.
    playbackRate: Math.min(1.25, Math.max(0.6, clip.durationSec / slot)),
    motion: undefined,
    card: undefined,
  }));
  return [...intro, ...frames.filter((f) => f.startSec >= end - 1e-6)];
}
