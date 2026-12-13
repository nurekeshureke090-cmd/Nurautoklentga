'use client';

/**
 * Alien Dance montage: still pose pictures swapped on the beat + hop/squash/sway,
 * backgrounds every ~30 s, confetti, beat sparkles and a white flash on scene changes.
 * Only plain <Img>/<div> transforms are used, so @remotion/web-renderer can export it.
 */
import { Audio } from '@remotion/media';
import { AbsoluteFill, Img, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { danceMotion, makeConfetti, sceneAt, sparklesAt, type DanceScene } from '@/lib/alien-dance/plan';

export const ALIEN_FPS = 30;

export interface AlienSprite { src: string; width: number; height: number }

export interface AlienDanceProps {
  durationSec: number;
  bpm: number;
  /** Seconds to the first beat of the music. */
  beatOffset: number;
  seed: number;
  scenes: DanceScene[];
  /** Pose sprites per alien colour id. */
  sprites: Record<string, AlienSprite[]>;
  backgrounds: string[];
  music: { src: string; durationSec: number; volume: number } | null;
  confetti: boolean;
}

export function AlienDanceComposition(props: AlienDanceProps) {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const scene = sceneAt(props.scenes, t);
  const portrait = H > W;
  const crew = scene.crew.filter((id) => props.sprites[id]?.length);
  const n = Math.max(1, crew.length);
  const slotW = W / n;
  const baseH = portrait ? Math.min(H * 0.42, (slotW / 0.62) * 0.95) : H * 0.62;
  const groundY = portrait ? H * 0.8 : H * 0.95;
  const bg = props.backgrounds.length ? props.backgrounds[scene.background % props.backgrounds.length] : undefined;
  const sceneT = t - scene.start;
  const sceneLen = Math.max(1, scene.end - scene.start);
  const zoom = 1 + 0.06 * (sceneT / sceneLen);
  const flash = scene.start > 0 && sceneT < 0.25 ? 1 - sceneT / 0.25 : 0;
  const confetti = props.confetti ? makeConfetti(portrait ? 70 : 90, props.seed) : [];
  const unit = Math.min(W, H);
  const musicFrames = props.music ? Math.max(1, Math.round(props.music.durationSec * fps)) : 0;

  return <AbsoluteFill style={{ backgroundColor: '#f6a37c', overflow: 'hidden' }}>
    {bg && <Img src={bg} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})`, transformOrigin: '50% 60%' }} />}

    {crew.map((id, i) => {
      const poses = props.sprites[id]!;
      const m = danceMotion(id, i, t, props.bpm, poses.length, props.seed, props.beatOffset);
      const sp = poses[m.poseIndex % poses.length]!;
      let h = baseH, w = (sp.width / sp.height) * h;
      if (w > slotW * 1.2) { w = slotW * 1.2; h = (sp.height / sp.width) * w; }
      const x = slotW * (i + 0.5);
      const lift = m.y * H;
      return <div key={id}>
        <div style={{ position: 'absolute', left: x - slotW * 0.3, top: groundY - unit * 0.025, width: slotW * 0.6, height: unit * 0.05, borderRadius: '50%', backgroundColor: 'rgba(0,0,0,0.2)', opacity: 1 + m.y * 12 }} />
        <div style={{ position: 'absolute', left: x - w / 2, top: groundY - h + lift, width: w, height: h, transformOrigin: '50% 100%', transform: `rotate(${m.rotate}deg) scale(${m.scaleX}, ${m.scaleY})` }}>
          <Img src={sp.src} style={{ width: '100%', height: '100%' }} />
        </div>
      </div>;
    })}

    {confetti.map((c, i) => {
      const y = (((c.y + c.vy * t) % 1.08) - 0.04) * H;
      const x = (c.x + Math.sin(t * 1.5 + c.phase) * c.sway) * W;
      const s = c.size * unit;
      return <div key={`c${i}`} style={{ position: 'absolute', left: x, top: y, width: c.round ? s : s * 2, height: c.round ? s : s * 0.6, borderRadius: c.round ? '50%' : 2, backgroundColor: c.colour, opacity: 0.85, transform: c.round ? undefined : `rotate(${(t * 180 + c.phase * 60) % 360}deg)` }} />;
    })}

    {props.confetti && sparklesAt(t, props.bpm, 8, props.beatOffset).map((s, i) => {
      const size = s.size * unit;
      return <div key={`s${i}`} style={{ position: 'absolute', left: s.x * W - size, top: s.y * H - size, width: size * 2, height: size * 2, opacity: s.alpha }}>
        <div style={{ position: 'absolute', left: size * 0.82, top: 0, width: size * 0.36, height: size * 2, borderRadius: size, backgroundColor: '#fff' }} />
        <div style={{ position: 'absolute', top: size * 0.82, left: 0, height: size * 0.36, width: size * 2, borderRadius: size, backgroundColor: '#fff' }} />
      </div>;
    })}

    {flash > 0 && <AbsoluteFill style={{ backgroundColor: '#ffffff', opacity: flash }} />}

    {props.music && Array.from({ length: Math.ceil(durationInFrames / musicFrames) }, (_, i) =>
      <Sequence key={`m${i}`} from={i * musicFrames} durationInFrames={Math.min(musicFrames, durationInFrames - i * musicFrames)}>
        <Audio src={props.music!.src} volume={props.music!.volume} />
      </Sequence>)}
  </AbsoluteFill>;
}
