'use client';

/**
 * huashu-motion filmini brauzerda kadr-ba-kadr render qilish.
 *
 * 1. Film `iframe` ichida ochiladi (`public/huashu-motion/om-engine.js` in'ektsiya qilinadi —
 *    huashu-motion'ning o'z renderer'i ham xuddi shunday qiladi).
 * 2. `window.__omEngine.seek(t)` har kadrni deterministik qilib qo'yadi (GSAP timeline paused).
 * 3. Kadr `modern-screenshot` bilan canvas'ga olinadi.
 * 4. `mediabunny` (WebCodecs) kadrlarni H.264 MP4 ga kodlaydi — server kerak emas.
 */

import { domToCanvas } from 'modern-screenshot';
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH } from 'mediabunny';
import { HUASHU_ASPECT, type HuashuFilmInput } from './film';

export type FilmStage = 'idle' | 'loading' | 'rendering' | 'encoding' | 'done' | 'error';

export interface FilmProgress {
  stage: FilmStage;
  /** 0..1 */
  progress: number;
  frame: number;
  totalFrames: number;
  etaSec: number | null;
  message?: string;
}

export interface RenderFilmOptions {
  input: HuashuFilmInput;
  /** Tezlik: har N kadrda bittasi (1 = to'liq) */
  fps?: number;
  onProgress?: (p: FilmProgress) => void;
  signal?: AbortSignal;
}

export interface RenderFilmResult {
  blob: Blob;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  frames: number;
}

function waitForReady(win: Window, timeoutMs = 30_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const poll = () => {
      const w = win as Window & { __omReady?: boolean; __omBootFailed?: string; __omEngine?: unknown };
      if (w.__omReady && w.__omEngine) return resolve();
      if (w.__omBootFailed) return reject(new Error(w.__omBootFailed));
      if (Date.now() - t0 > timeoutMs) return reject(new Error('Film yuklanmadi (30 s)'));
      setTimeout(poll, 40);
    };
    poll();
  });
}

/**
 * Filmni MP4 ga render qiladi. 1 daqiqalik film uchun ~600-900 kadr;
 * brauzerda 12–40 s (kompyuterga qarab).
 */
export async function renderFilmToMp4({
  input,
  fps,
  onProgress,
  signal,
}: RenderFilmOptions): Promise<RenderFilmResult> {
  const { width, height } = HUASHU_ASPECT[input.aspect];
  const outFps = Math.max(6, Math.min(60, Math.round(fps ?? 30)));

  const report = (p: FilmProgress) => onProgress?.(p);

  const { createHuashuFilmBlobUrl } = await import('./film-blob');
  const objectUrl = await createHuashuFilmBlobUrl(input);

  report({ stage: 'loading', progress: 0, frame: 0, totalFrames: 0, etaSec: null, message: 'Film yuklanmoqda…' });

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  iframe.style.cssText = `position:fixed;left:-10000px;top:0;border:0;width:${width}px;height:${height}px;visibility:hidden`;
  iframe.src = objectUrl;
  document.body.appendChild(iframe);

  const cleanup = () => {
    iframe.remove();
    URL.revokeObjectURL(objectUrl);
  };

  try {
    const win = iframe.contentWindow;
    if (!win) throw new Error('iframe oynasi yo‘q');
    await new Promise<void>((resolve) => {
      if (iframe.contentDocument?.readyState === 'complete') return resolve();
      iframe.addEventListener('load', () => resolve(), { once: true });
    });
    await waitForReady(win);

    const engine = (win as unknown as {
      __omEngine: {
        duration: () => number;
        seek: (t: number) => Promise<void>;
        preview: (t: number, playing?: boolean) => void;
        info: () => { width: number; height: number; fps: number };
      };
    }).__omEngine;
    const root = iframe.contentDocument?.querySelector('[data-composition-id]') as HTMLElement | null;
    if (!root) throw new Error('data-composition-id ildizi topilmadi');

    const duration = engine.duration();
    const totalFrames = Math.max(1, Math.round(duration * outFps));

    // ── MP4 chiqishi (mediabunny) ──
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });

    // 1×1 vaqtincha canvas — CanvasSource haqiqiy o'lchamni birinchi kadrdan oladi
    const stage = document.createElement('canvas');
    stage.width = width;
    stage.height = height;
    const ctx = stage.getContext('2d');
    if (!ctx) throw new Error('2D kontekst ochilmadi');
    const source = new CanvasSource(stage, {
      codec: 'avc',
      quality: QUALITY_HIGH,
      keyFrameInterval: 2,
    });
    output.addVideoTrack(source, { frameRate: outFps });
    await output.start();

    const startedAt = performance.now();
    for (let i = 0; i < totalFrames; i += 1) {
      if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      const t = i / outFps;
      // huashu-motion renderer'i ham `seek`ni ishlatadi: paused timeline + settle + ikki paint
      await engine.seek(t);

      const canvas = await domToCanvas(root, {
        width,
        height,
        scale: 1,
        backgroundColor: input.paper ?? '#0a0a0c',
        timeout: 8000,
      });

      // CanvasSource brauzer canvas'ining joriy holatini oladi — bitta kanvasga ko'chirib qo'yamiz
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(canvas, 0, 0, width, height);
      await source.add(t, 1 / outFps);

      const elapsed = (performance.now() - startedAt) / 1000;
      const done = i + 1;
      const speed = done / Math.max(elapsed, 0.001);
      report({
        stage: done >= totalFrames ? 'encoding' : 'rendering',
        progress: done / totalFrames,
        frame: done,
        totalFrames,
        etaSec: speed > 0 ? Math.round((totalFrames - done) / speed) : null,
        message: done >= totalFrames ? 'MP4 kodlanmoqda…' : `Kadr ${done}/${totalFrames}`,
      });
    }

    await output.finalize();
    const buffer = target.buffer;
    if (!buffer) throw new Error('MP4 buffer bo‘sh');
    const blob = new Blob([buffer], { type: 'video/mp4' });

    report({
      stage: 'done',
      progress: 1,
      frame: totalFrames,
      totalFrames,
      etaSec: 0,
      message: 'Tayyor',
    });

    return { blob, width, height, fps: outFps, durationSec: duration, frames: totalFrames };
  } finally {
    cleanup();
  }
}

export function openFilmInNewTab(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}
