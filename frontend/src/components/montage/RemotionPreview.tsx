'use client';

/**
 * Montaj preview — Remotion (github.com/remotion-dev/remotion) asosida.
 *
 * Ovoz davomiyligiga ko‘ra keyingi kadrga o‘tadi. Video kompozitsiyasi
 * `Sequence` bilan quriladi, shuning uchun preview aynan eksport bilan bir xil
 * vaqtda ishlaydi. `@remotion/player` brauzerda real vaqtda ijro etadi.
 */

import { Player, type PlayerRef } from '@remotion/player';
import { Audio, Video } from '@remotion/media';
import { AbsoluteFill, Img, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useCallback, useMemo, useRef } from 'react';
import StickFigure from '@/components/studio/StickFigure';
import type { StickSelection, StudioSfxTrack } from '@/lib/studio-effects';
import { frameRange, type SyncAudio } from '@/lib/synchronized-timeline';
import { cinematicCardMotion, type CinematicCard } from '@/lib/cinematic-card';
import { perspectiveBackground, perspectiveSweep, type DocumentaryMotion } from '@/lib/documentary-motion';
import type { DocumentaryChapterCard, DocumentaryMapOverlay, DocumentaryPolaroid, DocumentaryPortraitLayer } from '@/lib/history-documentary';
import { EMBER_GLOW, FILM_DISSOLVE_FRAMES, GRAIN_OPACITY, GRAIN_SVG, VIGNETTE, beatFlash, cameraBeatMove, cutFlash, dissolveOpacity, dust, embers, filmGrade, gateWeave, grainOffset, scratches, type FilmLook } from '@/lib/archival-film';

export interface MontageFrameItem {
  /** Global kadr raqami (#01, #02 ...) */
  num: number;
  /** Kadr matni (Flow prompti) — muqova sifatida ko'rsatiladi */
  prompt: string;
  /** Yuklangan rasm (bo'lsa) */
  src?: string | null;
  /** Kadr boshlanish sekundi */
  startSec: number;
  /** Kadr davomiyligi sekundi */
  durationSec: number;
  /** Qaysi sahnaga tegishli */
  sceneNum: number;
  act?: string;
  /** Ovoz matni bo'lagi — huashu-motion filmida ekranga chiqadi */
  voiceText?: string;
  /** Optional, flat-image perspective illusion for selected documentary shots. */
  motion?: DocumentaryMotion;
  /** An explicitly chosen image card, composited over this shot. */
  card?: CinematicCard;
  /** Optional whole-shot film treatment (Ken Burns, light warm grade, grain, scratches, vignette). */
  look?: FilmLook;
  /** Big on-screen date label (explainer look), e.g. "1177 BC". */
  label?: string;
  /** Video clips only: speed so the clip fills its slot (Veo intro). */
  playbackRate?: number;
  /** Optional user-selected vector puppet over the original image. */
  stick?: StickSelection;
  chapterCard?: DocumentaryChapterCard;
  mapOverlay?: DocumentaryMapOverlay;
  polaroid?: DocumentaryPolaroid;
  portraitLayers?: DocumentaryPortraitLayer[];
  transition?: 'ink-flash' | 'cut' | 'dissolve';
}

export interface MontageCompositionProps {
  frames: MontageFrameItem[];
  audioTracks?: SyncAudio[];
  sfxTracks?: StudioSfxTrack[];
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:5';
  voiceFileName?: string | null;
  musicFileName?: string | null;
  musicEnabled?: boolean;
  subscribeReminder?: boolean;
  /** Subscribe tugmasi chiqadigan kadr raqamlari (0-based) */
  reminderFrameIndexes?: number[];
  subtitles?: boolean;
  title?: string;
}

export function aspectToSize(ratio: MontageCompositionProps['aspectRatio']): { width: number; height: number } {
  if (ratio === '9:16') return { width: 720, height: 1280 };
  if (ratio === '1:1') return { width: 1080, height: 1080 };
  if (ratio === '4:5') return { width: 864, height: 1080 };
  return { width: 1280, height: 720 };
}

/** History documentary style lower-third date badge: classic serif pill centered at bottom. */
function DateLabel({ label }: { label: string }) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 140 } });
  const out = interpolate(frame, [Math.min(durationInFrames - 1, fps * 3.4), Math.min(durationInFrames, fps * 3.9)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: '50%', bottom: '6%', opacity: Math.min(enter, out), transform: `translate(-50%, ${(1 - enter) * 14}px)`, background: 'rgba(12, 12, 18, 0.84)', color: '#f8f5ec', fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: 700, fontSize: 32, letterSpacing: 1.5, padding: '8px 26px', border: '1.5px solid rgba(212, 184, 94, 0.75)', borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,0.6)', whiteSpace: 'nowrap' }}>
      {label}
    </div>
  );
}

/** Bitta kadr (6 sekund) — asta zoom + yumshoq fade */
function FrameShot({
  item,
  index,
  subscribeReminder,
  isReminder,
  subtitles,
  fadeIn = 0,
  fadeOut = 0,
}: {
  item: MontageFrameItem;
  index: number;
  subscribeReminder: boolean;
  isReminder: boolean;
  subtitles: boolean;
  /** Film dissolve: frames to fade in over the previous shot / out to black. */
  fadeIn?: number;
  fadeOut?: number;
}) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const zoom = interpolate(frame, [0, durationInFrames], [1.04, 1.1], { extrapolateRight: 'clamp' });
  const videoSource = item.src?.startsWith('data:video/') || item.src?.includes('/storage/videos/');
  const sweep = item.motion === 'perspective-sweep' && item.src && !videoSource;
  const film = !!item.look;
  // Old-film texture (grain, scratches, gate weave, embers) only for archival-film;
  // the cartoon explainer look stays clean and bright.
  const archival = item.look === 'archival-film';
  const burns = film && !sweep && !videoSource && !!item.src;
  const grade = archival ? filmGrade(frame) : film ? 'saturate(1.08) contrast(1.04)' : undefined;
  const grain = archival ? grainOffset(frame) : null;
  const shotFrames = frameRange(item.startSec, item.durationSec, fps).durationInFrames;
  const fade = Math.min(8, Math.max(0.25, durationInFrames / 3));
  // Film shots dissolve into each other (the previous shot keeps playing
  // underneath); other shots keep the old fade through black.
  const opacity = film ? dissolveOpacity(frame, durationInFrames, fadeIn, fadeOut) : interpolate(frame, [0, fade, durationInFrames - fade, durationInFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  // Ken Burns runs over the whole visible time, dissolve tail included.
  const motionFrames = Math.max(shotFrames, durationInFrames);
  const flash = film ? Math.max(cutFlash(frame, index), burns ? beatFlash(frame, shotFrames, fps) : 0) : 0;
  const cardMotion = cinematicCardMotion(frame, shotFrames, fps);
  const textIn = spring({ frame, fps, config: { damping: 200 } });
  const badge = spring({ frame: frame - durationInFrames * 0.5, fps, config: { damping: 14 } });

  return (
    <AbsoluteFill
      style={{
        opacity,
        backgroundColor: '#0c0c11',
        ...(sweep || burns ? { overflow: 'hidden' } : { transform: `scale(${zoom})` }),
      }}
    >
      <AbsoluteFill style={archival ? { transform: gateWeave(frame) } : undefined}>
      {videoSource && item.src ? (
        <Video src={item.src} muted playbackRate={item.playbackRate ?? 1} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: grade }} />
      ) : item.src ? (
        sweep ? <>
          <Img src={item.src} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', filter: grade ? `blur(3px) ${grade}` : 'blur(3px)', transform: perspectiveBackground(frame, shotFrames) }} />
          <Img src={item.src} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', transform: perspectiveSweep(frame, shotFrames), transformOrigin: 'center center', filter: grade, maskImage: 'radial-gradient(ellipse 50% 52% at 50% 50%, black 35%, transparent 100%)', WebkitMaskImage: 'radial-gradient(ellipse 50% 52% at 50% 50%, black 35%, transparent 100%)' }} />
        </> : <Img src={item.src} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: grade, ...(burns ? { transform: cameraBeatMove(frame, motionFrames, fps, index), transformOrigin: 'center center' } : {}) }} />
      ) : (
        <AbsoluteFill
          style={{
            background: `linear-gradient(${120 + ((index * 37) % 180)}deg, #1a1603 0%, #0c0c11 70%)`,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              fontFamily: 'ui-monospace, monospace',
              fontSize: 42,
              fontWeight: 800,
              color: '#facc15',
              opacity: 0.85,
            }}
          >
            #{String(item.num).padStart(2, '0')}
          </div>
        </AbsoluteFill>
      )}
      </AbsoluteFill>

      {film && grain && <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
        <AbsoluteFill style={{ background: VIGNETTE }} />
        <Img src={GRAIN_SVG} style={{ position: 'absolute', left: '-10%', top: '-10%', width: '120%', height: '120%', objectFit: 'cover', opacity: GRAIN_OPACITY, mixBlendMode: 'overlay', transform: `translate(${grain.x}px, ${grain.y}px)` }} />
        {scratches(frame).map((s, i) => <div key={`s${i}`} style={{ position: 'absolute', top: 0, bottom: 0, left: `${s.left}%`, width: 1.5, background: `rgba(240,230,210,${s.opacity.toFixed(3)})` }} />)}
        {dust(frame).map((d, i) => <div key={`d${i}`} style={{ position: 'absolute', left: `${d.left}%`, top: `${d.top}%`, width: d.size, height: d.size, borderRadius: d.size, background: 'rgba(20,16,10,0.7)' }} />)}
        {embers(frame).map((e, i) => <div key={`e${i}`} style={{ position: 'absolute', left: `${e.left}%`, top: `${e.top}%`, width: e.size * 3, height: e.size * 3, borderRadius: '50%', background: EMBER_GLOW, opacity: e.opacity, mixBlendMode: 'screen' }} />)}
        {flash > 0 && <AbsoluteFill style={{ backgroundColor: `rgba(255,236,200,${flash.toFixed(3)})` }} />}
      </AbsoluteFill>}

      {item.stick && <StickFigure selection={item.stick} />}
      {item.label && <DateLabel label={item.label} />}
      {item.chapterCard && <ChapterCardOverlay card={item.chapterCard} />}
      {item.mapOverlay && <MapMotionOverlay spec={item.mapOverlay} />}
      {item.polaroid && item.src && <PolaroidOverlay src={item.src} spec={item.polaroid} />}
      {item.portraitLayers?.length ? <PortraitStack layers={item.portraitLayers} /> : null}
      {item.transition === 'ink-flash' && <InkFlashOverlay />}
      {!archival && film && <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
        <AbsoluteFill style={{ background: VIGNETTE }} />
        <Img src={GRAIN_SVG} style={{ position: 'absolute', left: '-10%', top: '-10%', width: '120%', height: '120%', objectFit: 'cover', opacity: 0.045, mixBlendMode: 'overlay' }} />
        {flash > 0 && <AbsoluteFill style={{ backgroundColor: `rgba(255,255,255,${(flash * 0.8).toFixed(3)})` }} />}
      </AbsoluteFill>}

      {item.card && <div style={{
        position: 'absolute', top: '23%', width: '42%', aspectRatio: '16 / 9',
        ...(item.card.side === 'right' ? { right: '6%' } : { left: '6%' }),
        opacity: cardMotion.opacity,
        transform: `perspective(1400px) translateX(${item.card.side === 'right' ? cardMotion.offset : -cardMotion.offset}%) scale(${cardMotion.scale}) rotateY(${item.card.side === 'right' ? -cardMotion.rotation : cardMotion.rotation}deg)`,
        borderRadius: 14, padding: item.card.style === 'light' ? 8 : 4,
        background: item.card.style === 'light' ? '#f5f5f1' : '#c8f8ff',
        boxShadow: item.card.style === 'light' ? '0 18px 45px rgba(0,0,0,0.55)' : '0 0 18px #67e8f9, 0 0 42px rgba(99,102,241,0.7), 0 18px 45px rgba(0,0,0,0.5)',
        overflow: 'hidden',
      }}>
        <Img src={item.card.src} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', borderRadius: 7 }} />
      </div>}

      {/* Lower third — kadr matni */}
      {subtitles && <AbsoluteFill style={{ justifyContent: 'flex-end', padding: 28 }}>
        <div
          style={{
            transform: `translateY(${(1 - textIn) * 24}px)`,
            opacity: textIn,
            background: 'rgba(0,0,0,0.55)',
            borderLeft: '3px solid #facc15',
            borderRadius: 8,
            padding: '8px 12px',
            maxWidth: '78%',
          }}
        >
          <div style={{ fontFamily: 'ui-sans-serif, system-ui', fontSize: 13, fontWeight: 700, color: '#facc15' }}>
            Sahna {item.sceneNum} · kadr #{String(item.num).padStart(2, '0')}
          </div>
          {subtitles && (
            <div
              style={{
                fontFamily: 'ui-sans-serif, system-ui',
                fontSize: 15,
                lineHeight: 1.35,
                color: '#fff',
                marginTop: 2,
              }}
            >
              {item.voiceText ? (item.voiceText.length > 180 ? `${item.voiceText.slice(0, 180)}…` : item.voiceText) : ''}
            </div>
          )}
        </div>
      </AbsoluteFill>}

      {/* Subscribe eslatmasi */}
      {subscribeReminder && isReminder && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div
            style={{
              transform: `scale(${badge}) rotate(${(1 - badge) * -6}deg)`,
              background: '#dc2626',
              color: '#fff',
              fontFamily: 'ui-sans-serif, system-ui',
              fontWeight: 900,
              fontSize: 28,
              padding: '14px 26px',
              borderRadius: 14,
              boxShadow: '0 18px 40px rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            OBUNA BO&apos;LING 🔔
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
}

/**
 * Film dissolve plan for shot `i`: the shot stays on screen `tail` extra
 * frames under the next film shot, which fades in on its own voice cue, so
 * cut times stay exactly where the narration put them.
 */
export function filmDissolve(frames: MontageFrameItem[], i: number, fps: number): { tail: number; fadeIn: number; fadeOut: number } {
  const item = frames[i];
  if (!item?.look) return { tail: 0, fadeIn: 0, fadeOut: 0 };
  const range = frameRange(item.startSec, item.durationSec, fps);
  const next = frames[i + 1];
  const nextRange = next ? frameRange(next.startSec, next.durationSec, fps) : null;
  const touchesNext = !!next && !!nextRange && !!next.look && nextRange.from <= range.from + range.durationInFrames;
  const tail = touchesNext && nextRange ? Math.max(0, Math.min(FILM_DISSOLVE_FRAMES, Math.floor(nextRange.durationInFrames / 2)) - Math.max(0, nextRange.from - (range.from + range.durationInFrames))) : 0;
  // The very first shot starts at full brightness: a fade from black wastes
  // the opening second that decides whether a viewer stays.
  const fadeIn = i === 0 ? 0 : Math.max(1, Math.min(FILM_DISSOLVE_FRAMES, Math.floor(range.durationInFrames / 2)));
  return { tail, fadeIn, fadeOut: tail > 0 ? 0 : Math.min(FILM_DISSOLVE_FRAMES, Math.floor(range.durationInFrames / 3)) };
}


function ChapterCardOverlay({ card }: { card: DocumentaryChapterCard }) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const fadeOutStart = Math.max(14, Math.min(durationInFrames - 1, Math.round(fps * 2.25)));
  const fadeOutEnd = Math.max(fadeOutStart + 1, Math.min(durationInFrames, fadeOutStart + Math.round(fps * 0.55)));
  const opacity = interpolate(frame, [0, 10, fadeOutStart, fadeOutEnd], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const titleIn = spring({ frame: frame - 6, fps, config: { damping: 20, stiffness: 90 } });
  return (
    <AbsoluteFill style={{ opacity, zIndex: 20, alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, rgba(7,8,10,0.96), rgba(27,22,20,0.94) 58%, rgba(12,12,16,0.97))', borderTop: '3px solid rgba(177,45,48,0.7)', borderBottom: '3px solid rgba(177,45,48,0.7)' }}>
      <div style={{ position: 'absolute', inset: '5%', border: '1px solid rgba(201,173,89,0.35)' }} />
      <div style={{ color: '#c9ad59', fontFamily: 'Georgia, Times New Roman, serif', fontSize: 17, letterSpacing: 5, textTransform: 'uppercase', opacity: titleIn, marginBottom: 22 }}>{card.eyebrow}</div>
      <div style={{ maxWidth: '82%', color: '#f5f0e6', fontFamily: 'Georgia, Times New Roman, serif', fontSize: 58, fontWeight: 700, lineHeight: 1.08, textAlign: 'center', textShadow: '0 8px 30px rgba(0,0,0,0.75)', transform: 'translateY(' + ((1 - titleIn) * 22) + 'px)', opacity: titleIn }}>{card.title}</div>
      {card.date && <div style={{ marginTop: 24, color: '#c9ad59', fontFamily: 'Georgia, Times New Roman, serif', fontSize: 20, letterSpacing: 2 }}>{card.date}</div>}
      <div style={{ width: 110, height: 2, background: '#9d3437', marginTop: 28 }} />
    </AbsoluteFill>
  );
}

function MapMotionOverlay({ spec }: { spec: DocumentaryMapOverlay }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = interpolate(frame, [0, fps * 1.45, fps * 2.4], [0, 0.84, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const x1 = spec.from.x * 10;
  const y1 = spec.from.y * 5.62;
  const x2 = spec.to.x * 10;
  const y2 = spec.to.y * 5.62;
  const curveX = (x1 + x2) / 2;
  const curveY = Math.min(y1, y2) - 86;
  const path = 'M ' + x1 + ' ' + y1 + ' Q ' + curveX + ' ' + curveY + ' ' + x2 + ' ' + y2;
  const routeLength = 900;
  return (
    <AbsoluteFill style={{ zIndex: 12, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(13,17,19,0.12), transparent 45%, rgba(13,17,19,0.08))' }} />
      <svg viewBox="0 0 1000 562" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <defs>
          <marker id="nurauto-history-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#e5bd57" />
          </marker>
        </defs>
        <path d={path} fill="none" stroke="rgba(229,189,87,0.24)" strokeWidth="12" strokeLinecap="round" />
        <path d={path} fill="none" stroke="#e5bd57" strokeWidth="3.5" strokeDasharray={routeLength} strokeDashoffset={routeLength * (1 - progress)} strokeLinecap="round" markerEnd="url(#nurauto-history-arrow)" />
        <circle cx={x1} cy={y1} r="13" fill="#a73538" stroke="#f4e8cf" strokeWidth="4" />
        <circle cx={x2} cy={y2} r="11" fill="#d8b45b" stroke="#161719" strokeWidth="4" />
        <circle cx={x2} cy={y2} r="20" fill="none" stroke="#e5bd57" strokeWidth="2" opacity={0.4 + 0.35 * Math.sin(frame / 7)} />
        <text x={x1 + 19} y={y1 + 6} fill="#fff8e8" fontFamily="Georgia, serif" fontSize="20" paintOrder="stroke" stroke="#101214" strokeWidth="5">{spec.from.label}</text>
        <text x={x2 - 14} y={y2 - 24} textAnchor="end" fill="#fff8e8" fontFamily="Georgia, serif" fontSize="20" paintOrder="stroke" stroke="#101214" strokeWidth="5">{spec.to.label}</text>
        <path d="M 34 80 H 966 M 34 480 H 966" stroke="rgba(232,216,178,0.22)" strokeDasharray="5 11" strokeWidth="1.5" />
      </svg>
      <div style={{ position: 'absolute', top: '6%', left: '5%', padding: '8px 15px', background: 'rgba(13,17,19,0.82)', color: '#e9d8ad', border: '1px solid rgba(201,173,89,0.65)', fontFamily: 'Georgia, serif', fontSize: 18, letterSpacing: 2 }}>{spec.title}</div>
      <div style={{ position: 'absolute', right: '5%', bottom: '7%', padding: '7px 12px', background: 'rgba(13,17,19,0.72)', color: '#f3e7c8', fontFamily: 'Georgia, serif', fontSize: 13, letterSpacing: 2 }}>{spec.routeLabel}</div>
    </AbsoluteFill>
  );
}

function PolaroidOverlay({ src, spec }: { src: string; spec: DocumentaryPolaroid }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 17, stiffness: 105 } });
  const left = spec.side === 'left';
  const rotation = left ? -3.5 : 3.5;
  return (
    <div style={{ position: 'absolute', zIndex: 14, bottom: '12%', ...(left ? { left: '7%' } : { right: '7%' }), width: '27%', padding: '10px 10px 19px', background: '#eee9dd', boxShadow: '0 16px 45px rgba(0,0,0,0.58)', opacity: enter, transform: 'translateY(' + ((1 - enter) * 35) + 'px) rotate(' + rotation + 'deg) scale(' + (0.92 + enter * 0.08) + ')' }}>
      <Img src={src} style={{ width: '100%', aspectRatio: '4 / 3', display: 'block', objectFit: 'cover', filter: 'sepia(0.14) contrast(1.04)' }} />
      <div style={{ paddingTop: 11, color: '#292722', fontFamily: 'Georgia, Times New Roman, serif', fontSize: 14, letterSpacing: 1.2, textAlign: 'center' }}>{spec.caption}</div>
    </div>
  );
}

function PortraitStack({ layers }: { layers: DocumentaryPortraitLayer[] }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ zIndex: 15, overflow: 'hidden', pointerEvents: 'none' }}>
      {layers.slice(0, 5).map((layer, index) => {
        const revealAt = Math.max(0, layer.delaySec ?? index * 0.22);
        const enter = spring({ frame: frame - Math.round(revealAt * fps), fps, config: { damping: 18, stiffness: 90 } });
        const left = layer.x ?? (5 + index * 18);
        const width = layer.width ?? 32;
        return (
          <div key={layer.src + '-' + index} style={{ position: 'absolute', left: left + '%', bottom: 0, width: width + '%', height: '84%', opacity: enter, transform: 'translateY(' + ((1 - enter) * 52) + 'px) scale(' + (0.9 + enter * 0.1) + ')', transformOrigin: 'bottom center', filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.7))' }}>
            <Img src={layer.src} style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'bottom center' }} />
            {layer.name && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 8, margin: 'auto', width: 'fit-content', padding: '5px 9px', background: 'rgba(10,12,14,0.82)', color: '#f0dfb2', fontFamily: 'Georgia, serif', fontSize: 14 }}>{layer.name}</div>}
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

function InkFlashOverlay() {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 3, 12, 19], [0, 0.38, 0.09, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ zIndex: 25, pointerEvents: 'none', background: 'radial-gradient(ellipse at 50% 50%, rgba(178,38,45,0.72), rgba(178,38,45,0.05) 72%)', opacity }} />;
}

export function MontageComposition({ frames, audioTracks = [], sfxTracks = [], aspectRatio, subscribeReminder, reminderFrameIndexes, subtitles }: MontageCompositionProps) {
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {audioTracks.map((track, i) => {
        const range = frameRange(track.startSec, track.durationSec, fps);
        return <Sequence key={`audio-${track.part}-${i}`} {...range}><Audio src={track.src} /></Sequence>;
      })}
      {sfxTracks.map((track, i) => {
        const range = frameRange(track.startSec, track.durationSec, fps);
        return <Sequence key={`sfx-${i}`} {...range}><Audio src={track.src} volume={track.volume} /></Sequence>;
      })}
      {frames.map((item, i) => {
        const range = frameRange(item.startSec, item.durationSec, fps);
        const dissolve = filmDissolve(frames, i, fps);
        return (
          <Sequence key={`${item.num}-${i}`} from={range.from} durationInFrames={range.durationInFrames + dissolve.tail} premountFor={fps}>
            <FrameShot
              item={item}
              index={i}
              subscribeReminder={Boolean(subscribeReminder)}
              isReminder={Boolean(reminderFrameIndexes?.includes(i))}
              subtitles={Boolean(subtitles)}
              fadeIn={dissolve.fadeIn}
              fadeOut={dissolve.fadeOut}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}

/** Kompozitsiya uchun standart props (eksport va preview bir xil bo'lishi uchun) */
export function buildCompositionProps({
  frames,
  audioTracks,
  sfxTracks,
  aspectRatio,
  musicFileName,
  musicEnabled,
  subscribeReminder,
  subtitles = true,
  title,
}: {
  frames: MontageFrameItem[];
  audioTracks?: SyncAudio[];
  sfxTracks?: StudioSfxTrack[];
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:5';
  musicFileName?: string | null;
  musicEnabled?: boolean;
  subscribeReminder?: boolean;
  subtitles?: boolean;
  title?: string;
}): MontageCompositionProps {
  const reminderFrameIndexes =
    subscribeReminder && frames.length >= 6
      ? [Math.round(frames.length * 0.42), Math.round(frames.length * 0.68)]
      : [];
  return {
    frames,
    audioTracks,
    sfxTracks,
    aspectRatio,
    musicFileName: musicFileName ?? null,
    musicEnabled: Boolean(musicEnabled),
    subscribeReminder: Boolean(subscribeReminder),
    reminderFrameIndexes,
    subtitles: Boolean(subtitles),
    title,
  };
}

export interface RemotionPreviewHandle {
  play: () => void;
  pause: () => void;
  seek: (frame: number) => void;
}

export default function RemotionPreview({
  frames,
  audioTracks,
  sfxTracks,
  aspectRatio,
  musicFileName,
  musicEnabled,
  subscribeReminder,
  subtitles = true,
  title,
  onPlayerReady,
  onTimeUpdate,
}: {
  frames: MontageFrameItem[];
  audioTracks?: SyncAudio[];
  sfxTracks?: StudioSfxTrack[];
  aspectRatio: MontageCompositionProps['aspectRatio'];
  musicFileName?: string | null;
  musicEnabled?: boolean;
  subscribeReminder?: boolean;
  subtitles?: boolean;
  title?: string;
  onPlayerReady?: (handle: RemotionPreviewHandle) => void;
  onTimeUpdate?: (sec: number) => void;
}) {
  const playerRef = useRef<PlayerRef>(null);
  const { width, height } = aspectToSize(aspectRatio);
  const fps = 30;
  const totalFrames = Math.max(1, ...frames.map((item) => frameRange(item.startSec, item.durationSec, fps).from + frameRange(item.startSec, item.durationSec, fps).durationInFrames));

  /** Subscribe eslatmasi — video o'rtasida ikki marta */
  const reminderIndexes = useMemo(() => {
    if (!subscribeReminder || frames.length < 6) return [];
    return [Math.round(frames.length * 0.42), Math.round(frames.length * 0.68)];
  }, [subscribeReminder, frames.length]);

  const handleReady = useCallback(
    (ref: PlayerRef) => {
      playerRef.current = ref;
      onPlayerReady?.({
        play: () => ref.play(),
        pause: () => ref.pause(),
        seek: (frame: number) => ref.seekTo(frame),
      });
      ref.addEventListener('timeupdate', (e) => {
        onTimeUpdate?.((e.detail as { frame?: number } | undefined)?.frame ? ((e.detail as { frame: number }).frame) / fps : 0);
      });
    },
    [fps, onPlayerReady, onTimeUpdate],
  );

  if (frames.length === 0) {
    return (
      <div className="grid h-full w-full place-items-center rounded-xl border border-[#27272d] bg-[#0c0c11] text-center">
        <div>
          <p className="text-[12px] font-bold text-white">Kadrlar yo&apos;q</p>
          <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">Sahna rejasida kadrlar yarating</p>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#27272d] bg-black">
      <Player
        ref={(ref: PlayerRef | null) => {
          if (ref) handleReady(ref);
        }}
        component={MontageComposition}
        inputProps={{
          frames,
          audioTracks,
          sfxTracks,
          aspectRatio,
          subscribeReminder,
          reminderFrameIndexes: reminderIndexes,
          subtitles,
          musicFileName,
          musicEnabled,
          title,
        }}
        durationInFrames={totalFrames}
        fps={fps}
        compositionWidth={width}
        compositionHeight={height}
        style={{ width: '100%' }}
        controls
        loop
        acknowledgeRemotionLicense
      />
    </div>
  );
}
