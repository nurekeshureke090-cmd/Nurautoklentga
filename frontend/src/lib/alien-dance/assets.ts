/** Browser-only helpers: canvas drawing, cut-outs and audio decoding for Alien Dance. */
import { removeFlatBackground, stickerOutline, cutoutLooksValid } from './cutout';
import { drawPuppet, puppetCanvasSize } from './puppet';
import type { DancePose } from './plan';
import type { AlienSprite } from '@/components/alien-dance/AlienDanceComposition';

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toBlob(c: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Rasm yaratilmadi'))), type, quality));
}

export async function puppetSprite(hex: string, rig: DancePose['rig'], size = 600): Promise<{ blob: Blob; width: number; height: number }> {
  const { width, height } = puppetCanvasSize(size);
  const c = canvas(width, height);
  drawPuppet(c.getContext('2d')!, hex, rig, size);
  return { blob: await toBlob(c), width, height };
}

/** Built-in backgrounds (used until Flow backgrounds exist): desert sunset, rainbow meadow, space night. */
export async function builtinBackground(index: number, w: number, h: number): Promise<Blob> {
  const c = canvas(w, h);
  const cx = c.getContext('2d')!;
  const lin = (y0: number, y1: number, stops: Array<[number, string]>) => { const g = cx.createLinearGradient(0, y0, 0, y1); for (const [o, col] of stops) g.addColorStop(o, col); return g; };
  const kind = index % 3;
  const groundTop = h * 0.6;
  let seed = 3 + index;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  if (kind === 0) {
    cx.fillStyle = lin(0, groundTop, [[0, '#8c519e'], [0.6, '#ff8c66'], [1, '#ffd98c']]); cx.fillRect(0, 0, w, h);
    cx.fillStyle = 'rgba(255,238,153,0.9)'; cx.beginPath(); cx.arc(w * 0.62, groundTop - h * 0.02, h * 0.16, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = lin(groundTop, h, [[0, '#c7806b'], [1, '#7a4238']]); cx.fillRect(0, groundTop, w, h);
    for (let i = 0; i < 600; i++) { const y = groundTop + rnd() * (h - groundTop); cx.fillStyle = `rgba(80,40,30,${0.15 + rnd() * 0.25})`; cx.beginPath(); cx.arc(rnd() * w, y, 1 + ((y - groundTop) / h) * 6 * rnd(), 0, Math.PI * 2); cx.fill(); }
  } else if (kind === 1) {
    cx.fillStyle = lin(0, groundTop, [[0, '#73bfff'], [1, '#d9f2ff']]); cx.fillRect(0, 0, w, h);
    ['#ff3333', '#ff9919', '#ffe633', '#4dcc4d', '#3399ff', '#8040e6'].forEach((col, i) => {
      cx.strokeStyle = col; cx.globalAlpha = 0.75; cx.lineWidth = h * 0.03;
      cx.beginPath(); cx.arc(w / 2, groundTop + h * 0.02, h * (0.55 - i * 0.03), Math.PI, 2 * Math.PI); cx.stroke();
    });
    cx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) { cx.fillStyle = 'rgba(255,255,255,0.9)'; const x = rnd() * w, y = rnd() * h * 0.3; for (let k = 0; k < 4; k++) { cx.beginPath(); cx.arc(x + k * h * 0.04, y + (k % 2) * h * 0.01, h * 0.035, 0, Math.PI * 2); cx.fill(); } }
    cx.fillStyle = lin(groundTop - h * 0.02, h, [[0, '#8cd973'], [1, '#40994d']]); cx.fillRect(0, groundTop - h * 0.02, w, h);
  } else {
    cx.fillStyle = lin(0, h, [[0, '#140d38'], [0.6, '#4d2680'], [1, '#734099']]); cx.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) { cx.fillStyle = `rgba(255,255,255,${0.4 + rnd() * 0.6})`; cx.beginPath(); cx.arc(rnd() * w, rnd() * groundTop, 1 + rnd() * 2, 0, Math.PI * 2); cx.fill(); }
    cx.fillStyle = '#ffa673'; cx.beginPath(); cx.arc(w * 0.85, h * 0.2, h * 0.09, 0, Math.PI * 2); cx.fill();
    cx.strokeStyle = 'rgba(255,204,153,0.8)'; cx.lineWidth = 4; cx.beginPath(); cx.ellipse(w * 0.85, h * 0.2, h * 0.16, h * 0.03, -0.2, 0, Math.PI * 2); cx.stroke();
    cx.fillStyle = '#8cc8ff'; cx.beginPath(); cx.arc(w * 0.12, h * 0.14, h * 0.035, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = lin(groundTop, h, [[0, '#6b4799'], [1, '#3d2666']]); cx.fillRect(0, groundTop, w, h);
  }
  return toBlob(c, 'image/jpeg', 0.9);
}

async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob);
}

/**
 * Cut a Flow pose picture out of its white background and give it the white sticker
 * outline. Returns null when the background could not be separated (e.g. Flow drew a scene).
 */
export async function cutoutPose(blob: Blob, maxSide = 900): Promise<{ blob: Blob; width: number; height: number } | null> {
  const bmp = await loadBitmap(blob);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = canvas(w, h);
  const cx = c.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const cut = removeFlatBackground({ data: cx.getImageData(0, 0, w, h).data, width: w, height: h });
  if (!cutoutLooksValid(cut)) return null;
  const st = stickerOutline(cut, Math.max(4, Math.round(Math.max(w, h) * 0.009)));
  const out = canvas(st.width, st.height);
  out.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(st.data), st.width, st.height), 0, 0);
  return { blob: await toBlob(out), width: st.width, height: st.height };
}

export async function decodeAudio(file: Blob): Promise<{ pcm: Float32Array; rate: number; durationSec: number }> {
  const ctx = new AudioContext();
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    return { pcm: buf.getChannelData(0).slice(), rate: buf.sampleRate, durationSec: buf.duration };
  } finally { void ctx.close(); }
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const bin = atob(base64.replace(/^data:[^,]+,/, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

export function spriteFrom(url: string, width: number, height: number): AlienSprite { return { src: url, width, height }; }
