'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Download, Play, Swords, Film } from 'lucide-react';

const chapters: [number, string][] = [
  'Qamal','Alesia','Ichki devor','Tashqi devor','Yordam kuchlari','Saflar',
  'Yaqin jang','Hujum','Otliqlar','Qanotdan hujum','Chekinish','Qamal yakuni'
].map((label,i): [number,string] => [i*120,label]);

export default function Battles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<import('@/lib/alesia-threejs').BattleScene | null>(null);
  const frameRef = useRef(0);
  const rafRef = useRef(0);
  const [active, setActive] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [frame, setFrame] = useState(0);
  const [loading, setLoading] = useState(true);
  

  // Total frames: 1440 (60s × 24fps)
  const TOTAL_FRAMES = 1440;
  const FPS = 24;

  const jumpToChapter = useCallback((chapterFrame: number) => {
    frameRef.current = chapterFrame;
    setFrame(chapterFrame);
    setActive(Math.max(0, chapters.filter(([f]) => f <= chapterFrame).length - 1));
    sceneRef.current?.goToFrame(chapterFrame);
  }, []);

  // Initialize Three.js scene
  useEffect(() => {
    if (!canvasRef.current) return;
    let alive = true;
    let cleanup: (() => void) | undefined;

    import('@/lib/alesia-threejs').then(({ BattleScene }) => {
      if (!alive || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const scene = new BattleScene(canvas);
      sceneRef.current = scene;
      setLoading(false);

      // Resize handler
      const onResize = () => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if(w && h){ scene.resize(w, h); scene.goToFrame(frameRef.current); }
      };
      window.addEventListener('resize', onResize);
      cleanup = () => window.removeEventListener('resize', onResize);
    });

    return () => {
      alive = false;
      cleanup?.();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Animation loop
  useEffect(() => {
    if (!isPlaying) {
      cancelAnimationFrame(rafRef.current);
      return;
    }
    let last = performance.now();
    const loop = (now: number) => {
      rafRef.current = requestAnimationFrame(loop);
      if (now - last < 1000 / FPS) return;
      const elapsed = Math.floor((now - last) * FPS / 1000);
      last += elapsed * 1000 / FPS;
      frameRef.current = (frameRef.current + elapsed) % TOTAL_FRAMES;
      const f = frameRef.current;
      sceneRef.current?.goToFrame(f);
      setFrame(f);
      setActive(Math.max(0, chapters.filter(([cf]) => cf <= f).length - 1));
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying]);

  // Export current frame as PNG (simple screenshot)
  const exportFrame = useCallback(() => {
    if (!canvasRef.current) return;
    sceneRef.current?.goToFrame(frameRef.current);
    const link = document.createElement('a');
    link.download = `alesia-frame-${frameRef.current}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  }, []);

  const currentTime = `0:${String(Math.floor(frameRef.current / FPS)).padStart(2, '0')}`;
  const totalTime = `1:00`;

  return (
    <main className="mx-auto max-w-6xl space-y-5 py-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-amber-500">
            <Swords size={18} />3D Historical Battles
          </div>
          <h1 className="mt-2 text-3xl font-bold">Alesia qamali</h1>
          <p className="mt-1 text-sm opacity-75">Galliya · miloddan avvalgi 52-yil · Three.js fotorealistik rekonstruksiya</p>
        </div>
        <span className="text-sm opacity-75">01:00 · 24 fps · Real-time 3D WebGL</span>
      </header>

      {/* Three.js Canvas */}
      <div className="overflow-hidden rounded-2xl border border-amber-500/30 bg-black">
        <div className="relative aspect-video w-full">
          <canvas
            ref={canvasRef}
            className="h-full w-full"
            style={{ display: 'block' }}
          />
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80">
              <div className="text-center">
                <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
                <p className="text-sm text-amber-200">Three.js sahna yuklanmoqda...</p>
              </div>
            </div>
          )}
        </div>

        {/* Controls bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 px-4 py-3 text-white">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsPlaying(p => !p)}
              className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black hover:bg-amber-300"
            >
              {isPlaying ? '⏸ To\'xtatish' : '▶ Ijro etish'}
            </button>
            <div className="flex items-center gap-2 text-sm">
              <Play className="text-amber-400" size={16} />
              <span className="font-mono">{currentTime} / {totalTime}</span>
              <span className="text-gray-400">·</span>
              <span className="text-amber-300">{chapters[active]?.[1] ?? 'Alesia'}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {/* Progress bar */}
            <input
              type="range"
              min={0}
              max={TOTAL_FRAMES - 1}
              value={frame}
              onChange={e => {
                const f = Number(e.target.value);
                frameRef.current = f;
                setFrame(f);
                sceneRef.current?.goToFrame(f);
                setActive(Math.max(0, chapters.filter(([cf]) => cf <= f).length - 1));
              }}
              className="w-40 accent-amber-400"
            />
            <button
              onClick={exportFrame}
              className="flex items-center gap-2 rounded-lg border border-amber-400/50 px-3 py-2 text-sm text-amber-300 hover:bg-amber-400/10"
            >
              <Film size={15} /> Kadr saqlash
            </button>
          </div>
        </div>
      </div>

      <p className="text-sm opacity-70">
        Real-time Three.js WebGL renderer. Jangchilar, devorlar, o'rmon va yer kodi orqali yaratilgan — PBR material va HDR yoritish bilan.
      </p>

      {/* Chapters */}
      <section>
        <h2 className="mb-3 font-semibold">Sahnalar</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {chapters.map(([f, chapter], i) => (
            <button
              key={chapter}
              aria-pressed={i === active}
              onClick={() => jumpToChapter(f)}
              className={`rounded-lg border p-3 text-left text-sm ${
                i === active
                  ? 'border-amber-500 bg-amber-500/15'
                  : 'border-slate-500/30 hover:border-amber-500'
              }`}
            >
              <span className="mr-2 font-mono text-xs text-amber-500">
                0:{String(Math.floor(f / FPS)).padStart(2, '0')}
              </span>
              {chapter}
            </button>
          ))}
        </div>
      </section>

      <p className="text-sm opacity-70">
        Manba — Yuliy Sezar, Galliya urushi, VII kitob, 68–89. Relyef, masofa va jangchilar soni shartli.
      </p>
    </main>
  );
}
