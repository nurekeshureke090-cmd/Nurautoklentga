'use client';

/**
 * Remotion composition for an auto-edited Roblox gameplay video.
 * Only CSS that @remotion/web-renderer draws is used (transforms, opacity,
 * text-shadow, solid colours) — no CSS filters (they break the Safari export).
 */

import { Audio, Video } from '@remotion/media';
import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Caption, Clip, Popup, Shake, Zoom } from '@/lib/roblox/edit-plan';

export interface RobloxVoiceTrack { src: string; outStart: number; durSec: number }

export interface RobloxCompositionProps {
  src: string;
  clips: Clip[];
  zooms: Zoom[];
  shakes: Shake[];
  popups: Popup[];
  captions: Caption[];
  voices: RobloxVoiceTrack[];
  title: string;
  /** Volume of the recording's own sound (lower under generated commentary). */
  gameVolume: number;
  totalSec: number;
  showTitle: boolean;
  showSubscribe: boolean;
}

export const ROBLOX_FPS = 30;

export function robloxSize(aspect: '16:9' | '9:16'): { width: number; height: number } {
  return aspect === '9:16' ? { width: 720, height: 1280 } : { width: 1280, height: 720 };
}

const STROKE = '0 0 2px #000, 3px 3px 0 #000, -3px 3px 0 #000, 3px -3px 0 #000, -3px -3px 0 #000, 0 6px 10px rgba(0,0,0,.55)';
const FONT = '"Arial Black", "Arial Bold", Impact, system-ui, sans-serif';

/** Punch-in scale at time t (seconds) from all zooms. */
export function zoomAt(zooms: Zoom[], t: number, fps: number): number {
  let scale = 1;
  for (const z of zooms) {
    const local = t - z.outTime;
    if (local < -0.05 || local > z.holdSec + 0.5) continue;
    const inP = spring({ frame: Math.round(local * fps), fps, config: { damping: 14, stiffness: 220 }, durationInFrames: 7 });
    const outP = interpolate(local, [z.holdSec, z.holdSec + 0.45], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    scale = Math.max(scale, 1 + (z.scale - 1) * Math.min(inP, outP));
  }
  return scale;
}

export function shakeAt(shakes: Shake[], t: number): { x: number; y: number; r: number } {
  for (const s of shakes) {
    const local = t - s.outTime;
    if (local < 0 || local > s.durSec) continue;
    const k = 1 - local / s.durSec;
    const f = local * 60;
    return { x: Math.sin(f * 2.1) * 18 * k, y: Math.cos(f * 2.7) * 14 * k, r: Math.sin(f * 1.7) * 1.2 * k };
  }
  return { x: 0, y: 0, r: 0 };
}

function PopupText({ popup, index }: { popup: Popup; index: number }) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 9, stiffness: 260 } });
  const end = popup.durSec * fps;
  const fade = interpolate(frame, [end - 6, end], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const tilt = index % 2 === 0 ? -6 : 5;
  const side = index % 3 === 0 ? '50%' : index % 3 === 1 ? '30%' : '70%';
  return (
    <div style={{ position: 'absolute', left: side, top: '22%', transform: `translate(-50%, -50%) scale(${0.3 + 0.7 * pop}) rotate(${tilt}deg)`, opacity: fade, fontFamily: FONT, fontSize: Math.round(width * 0.07), color: popup.color, textShadow: STROKE, whiteSpace: 'nowrap', letterSpacing: 1 }}>
      {popup.text}
    </div>
  );
}

function CaptionText({ caption }: { caption: Caption }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const words = caption.text.split(/\s+/);
  const per = ((caption.outEnd - caption.outStart) * fps) / Math.max(1, words.length);
  const active = Math.min(words.length - 1, Math.floor(frame / Math.max(1, per)));
  const pop = spring({ frame, fps, config: { damping: 12, stiffness: 300 }, durationInFrames: 6 });
  const portrait = height > width;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: portrait ? '64%' : '78%', display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0 0.3em', padding: '0 6%', transform: `scale(${0.85 + 0.15 * pop})`, fontFamily: FONT, fontSize: Math.round((portrait ? width * 0.085 : width * 0.042)), textTransform: 'uppercase', textShadow: STROKE, lineHeight: 1.15, textAlign: 'center' }}>
      {words.map((w, i) => <span key={i} style={{ color: i === active ? '#FFE14D' : '#FFFFFF' }}>{w}</span>)}
    </div>
  );
}

function TitleCard({ title }: { title: string }) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const inP = spring({ frame, fps, config: { damping: 12 } });
  const out = interpolate(frame, [2.2 * fps, 2.7 * fps], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', top: '7%', left: '50%', transform: `translateX(-50%) translateY(${(1 - inP) * -120}px)`, opacity: out, background: '#E2231A', color: '#fff', padding: '0.25em 0.7em', borderRadius: 18, border: '6px solid #fff', fontFamily: FONT, fontSize: Math.round(width * 0.04), textShadow: '3px 3px 0 #000', maxWidth: '88%', textAlign: 'center', textTransform: 'uppercase' }}>
      {title}
    </div>
  );
}

function SubscribeCard() {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 10, stiffness: 200 } });
  const bounce = 1 + Math.sin(frame / 5) * 0.03;
  return (
    <div style={{ position: 'absolute', bottom: '9%', left: '50%', transform: `translateX(-50%) scale(${pop * bounce})`, background: '#FF0000', color: '#fff', padding: '0.3em 0.9em', borderRadius: 999, fontFamily: FONT, fontSize: Math.round(width * 0.035), border: '5px solid #fff', boxShadow: '0 8px 0 #8a0000' }}>
      SUBSCRIBE 🔔
    </div>
  );
}

function CutFlash() {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ background: '#fff', opacity: interpolate(frame, [0, 3], [0.55, 0], { extrapolateRight: 'clamp' }) }} />;
}

export function RobloxComposition(props: RobloxCompositionProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const scale = zoomAt(props.zooms, t, fps);
  const shake = shakeAt(props.shakes, t);
  const total = Math.round(props.totalSec * fps);
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px) rotate(${shake.r}deg) scale(${scale})` }}>
        {props.clips.map((c, i) => {
          const from = Math.round(c.outStart * fps);
          const dur = Math.max(1, Math.round((c.srcEnd - c.srcStart) * fps));
          return (
            <Sequence key={`clip-${i}`} from={from} durationInFrames={dur}>
              <Video src={props.src} trimBefore={Math.round(c.srcStart * fps)} volume={props.gameVolume} objectFit="cover" style={{ width: '100%', height: '100%' }} />
            </Sequence>
          );
        })}
      </AbsoluteFill>
      {props.clips.slice(1).map((c, i) => (
        <Sequence key={`flash-${i}`} from={Math.round(c.outStart * fps)} durationInFrames={4}><CutFlash /></Sequence>
      ))}
      {props.voices.map((v, i) => (
        <Sequence key={`voice-${i}`} from={Math.round(v.outStart * fps)} durationInFrames={Math.max(1, Math.ceil(v.durSec * fps) + 2)}><Audio src={v.src} /></Sequence>
      ))}
      {props.captions.map((c, i) => (
        <Sequence key={`cap-${i}`} from={Math.round(c.outStart * fps)} durationInFrames={Math.max(1, Math.round((c.outEnd - c.outStart) * fps))}><CaptionText caption={c} /></Sequence>
      ))}
      {props.popups.map((p, i) => (
        <Sequence key={`pop-${i}`} from={Math.round(p.outTime * fps)} durationInFrames={Math.max(1, Math.round(p.durSec * fps))}><PopupText popup={p} index={i} /></Sequence>
      ))}
      {props.showTitle && props.title && <Sequence from={0} durationInFrames={Math.round(2.8 * fps)}><TitleCard title={props.title} /></Sequence>}
      {props.showSubscribe && total > 10 * fps && <Sequence from={total - Math.round(4 * fps)} durationInFrames={Math.round(4 * fps)}><SubscribeCard /></Sequence>}
    </AbsoluteFill>
  );
}
