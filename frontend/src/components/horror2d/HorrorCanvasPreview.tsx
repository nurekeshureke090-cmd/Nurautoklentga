'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CaptionWord, HorrorProject } from '@/lib/horror2d/types';
import { FPS, OUT_H, OUT_W } from '@/lib/horror2d/types';
import { projectDuration, renderFrame } from '@/lib/horror2d/render';
import {preloadCinematicArt} from '@/lib/horror2d/cinematic-art';

interface Props {
  project: Pick<HorrorProject, 'shots' | 'cast' | 'style'>;
  audioBytes?: Uint8Array | null;
  audioMime?: string;
  mouth?: Float32Array | null;
  captions?: CaptionWord[] | null;
}

export default function HorrorCanvasPreview({ project, audioBytes, audioMime = 'audio/mpeg', mouth = null, captions = null }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef(0);
  const clockRef = useRef({ base: 0, startedAt: 0 }); // silent-timeline clock
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  const filmEnd = useMemo(() => projectDuration(project.shots), [project.shots]);
  const duration = Math.max(filmEnd, audioDuration, 0.1);

  const audioUrl = useMemo(() => {
    if (!audioBytes || audioBytes.length === 0 || typeof window === 'undefined') return null;
    return URL.createObjectURL(new Blob([audioBytes.slice().buffer as ArrayBuffer], { type: audioMime }));
  }, [audioBytes, audioMime]);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  const currentTime = useCallback(() => {
    const a = audioRef.current;
    if (a && audioUrl) return a.currentTime;
    const c = clockRef.current;
    return c.startedAt ? Math.min(duration, c.base + (performance.now() - c.startedAt) / 1000) : c.base;
  }, [audioUrl, duration]);

  const draw = useCallback((t: number) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) renderFrame(ctx, project, t, mouth, captions, { width: OUT_W, height: OUT_H });
  }, [project, mouth, captions]);

  useEffect(()=>{let live=true;if(project.shots.some(s=>s.directed))void preloadCinematicArt().then(()=>{if(live)draw(time);});return()=>{live=false;};},[draw,project.shots]);
  // redraw when paused (scrub, data change)
  useEffect(() => { if (!playing) draw(time); }, [draw, time, playing]);

  useEffect(() => {
    if (!playing) return undefined;
    const loop = () => {
      const t = currentTime();
      draw(t);
      setTime(t);
      if (t >= duration - 0.02) { setPlaying(false); audioRef.current?.pause(); clockRef.current = { base: duration, startedAt: 0 }; return; }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, currentTime, draw, duration]);

  const toggle = () => {
    if (playing) {
      audioRef.current?.pause();
      clockRef.current = { base: currentTime(), startedAt: 0 };
      setPlaying(false);
      return;
    }
    const start = time >= duration - 0.05 ? 0 : time;
    clockRef.current = { base: start, startedAt: performance.now() };
    if (audioRef.current && audioUrl) { audioRef.current.currentTime = start; void audioRef.current.play(); }
    setPlaying(true);
  };

  const seek = (v: number) => {
    clockRef.current = { base: v, startedAt: playing ? performance.now() : 0 };
    if (audioRef.current && audioUrl) audioRef.current.currentTime = v;
    setTime(v);
  };

  return (
    <div className="w-full space-y-2">
      <div className="w-full overflow-hidden rounded-xl border border-white/10 bg-black" style={{ aspectRatio: '16 / 9' }}>
        <canvas ref={canvasRef} width={OUT_W} height={OUT_H} className="block h-full w-full" />
      </div>
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="auto"
          onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
          onEnded={() => setPlaying(false)}
        />
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600"
        >
          {playing ? 'To‘xtatish' : 'Ijro etish'}
        </button>
        <input
          type="range"
          min={0}
          max={duration}
          step={1 / FPS}
          value={Math.min(time, duration)}
          onChange={(e) => seek(Number(e.target.value))}
          className="flex-1"
          aria-label="Vaqt chizig‘i"
        />
        <span className="w-24 text-right text-xs tabular-nums text-white/70">
          {time.toFixed(1)} / {duration.toFixed(1)} s
        </span>
      </div>
    </div>
  );
}

