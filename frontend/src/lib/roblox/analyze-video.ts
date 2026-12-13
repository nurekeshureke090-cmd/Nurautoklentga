'use client';

/**
 * Reads the uploaded gameplay file in the browser (mediabunny, already shipped with
 * @remotion/web-renderer): loudness + picture motion per 0.5 s, small JPEG frames for
 * the AI, and 16 kHz mono PCM of the sound for the voice check / transcription.
 * Nothing is uploaded to the site's server.
 */

import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input } from 'mediabunny';
import { SIGNAL_STEP } from './edit-plan';

export interface VideoAnalysis {
  durationSec: number;
  width: number;
  height: number;
  energy: number[];
  motion: number[];
  /** JPEG frames (base64, no prefix) with their source time. */
  frames: Array<{ t: number; data: string }>;
  /** 16 kHz mono 16-bit PCM of the whole sound track (null when the file has no audio). */
  pcm16k: Int16Array | null;
  hasAudio: boolean;
}

const PCM_RATE = 16000;

function toBase64Jpeg(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<string> {
  const blobPromise = 'convertToBlob' in canvas
    ? canvas.convertToBlob({ type: 'image/jpeg', quality: 0.6 })
    : new Promise<Blob>((resolve, reject) => (canvas as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG'))), 'image/jpeg', 0.6));
  return blobPromise.then(async (blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  });
}

export async function analyzeGameplay(file: File, onProgress?: (stage: string, ratio: number) => void, signal?: AbortSignal): Promise<VideoAnalysis> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error('Faylda video topilmadi. MP4/WebM/MOV gameplay yozuvini tanlang.');
    if (!(await video.canDecode())) throw new Error('Brauzer bu video kodekini o‘qiy olmaydi. Chrome yoki Edge’da MP4 (H.264) faylni sinab ko‘ring.');
    const durationSec = await input.computeDuration();
    if (!(durationSec > 1)) throw new Error('Video juda qisqa yoki buzilgan.');
    const n = Math.ceil(durationSec / SIGNAL_STEP);

    // ---- sound: loudness per window + 16 kHz PCM ----
    const energy = new Array<number>(n).fill(0);
    const counts = new Array<number>(n).fill(0);
    const audio = await input.getPrimaryAudioTrack();
    let pcm16k: Int16Array | null = null;
    if (audio && (await audio.canDecode())) {
      pcm16k = new Int16Array(Math.ceil(durationSec * PCM_RATE) + PCM_RATE);
      const sink = new AudioBufferSink(audio);
      for await (const { buffer, timestamp } of sink.buffers()) {
        if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
        const rate = buffer.sampleRate;
        const chans = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
        const len = buffer.length;
        for (let i = 0; i < len; i++) {
          let v = 0;
          for (const ch of chans) v += ch[i]!;
          v /= chans.length || 1;
          const t = timestamp + i / rate;
          if (t < 0) continue;
          const w = Math.floor(t / SIGNAL_STEP);
          if (w < n) { energy[w]! += v * v; counts[w]!++; }
        }
        // Decimate to 16 kHz (box filter over the source samples).
        const ratio = rate / PCM_RATE;
        const first = Math.max(0, Math.ceil(timestamp * PCM_RATE));
        const last = Math.min(pcm16k.length - 1, Math.floor((timestamp + len / rate) * PCM_RATE));
        for (let j = first; j <= last; j++) {
          const center = (j / PCM_RATE - timestamp) * rate;
          const a = Math.max(0, Math.floor(center - ratio / 2)), b = Math.min(len - 1, Math.ceil(center + ratio / 2));
          let sum = 0, cnt = 0;
          for (let k = a; k <= b; k++) { let v = 0; for (const ch of chans) v += ch[k]!; sum += v / (chans.length || 1); cnt++; }
          const s = cnt ? sum / cnt : 0;
          pcm16k[j] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
        }
        onProgress?.('Ovoz o‘qilmoqda…', Math.min(0.45, (timestamp / durationSec) * 0.45));
      }
    }
    for (let i = 0; i < n; i++) energy[i] = counts[i] ? Math.sqrt(energy[i]! / counts[i]!) : 0;

    // ---- picture: motion per window + AI frames ----
    const aspect = video.displayWidth / Math.max(1, video.displayHeight);
    const fw = aspect >= 1 ? 384 : Math.round(384 * aspect);
    const fh = aspect >= 1 ? Math.round(384 / aspect) : 384;
    const sink = new CanvasSink(video, { width: fw, height: fh, fit: 'fill', poolSize: 2 });
    const small = new OffscreenCanvas(32, 18);
    const sctx = small.getContext('2d', { willReadFrequently: true })!;
    const motion = new Array<number>(n).fill(0);
    const frames: VideoAnalysis['frames'] = [];
    const frameEvery = Math.max(4, Math.ceil(durationSec / 90));
    let nextFrame = 0;
    let prev: Uint8ClampedArray | null = null;
    const times = Array.from({ length: n }, (_, i) => Math.min(durationSec - 0.05, i * SIGNAL_STEP + SIGNAL_STEP / 2));
    let i = 0;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      const t = times[i]!;
      if (wrapped) {
        sctx.drawImage(wrapped.canvas as CanvasImageSource, 0, 0, 32, 18);
        const px = sctx.getImageData(0, 0, 32, 18).data;
        if (prev) {
          let diff = 0;
          for (let k = 0; k < px.length; k += 4) diff += Math.abs(px[k]! - prev[k]!) + Math.abs(px[k + 1]! - prev[k + 1]!) + Math.abs(px[k + 2]! - prev[k + 2]!);
          motion[i] = diff / (px.length / 4) / 765;
        }
        prev = new Uint8ClampedArray(px);
        if (t >= nextFrame) { frames.push({ t: Math.round(t * 10) / 10, data: await toBase64Jpeg(wrapped.canvas) }); nextFrame = t + frameEvery; }
      }
      i++;
      if (i % 20 === 0) onProgress?.('Kadrlar tahlil qilinmoqda…', 0.45 + 0.55 * (i / n));
    }
    if (n > 1) motion[0] = motion[1] ?? 0;
    onProgress?.('Tahlil tayyor', 1);
    return { durationSec, width: video.displayWidth, height: video.displayHeight, energy, motion, frames, pcm16k, hasAudio: !!pcm16k };
  } finally {
    input.dispose?.();
  }
}

/** WAV (16 kHz mono) bytes for a slice of the PCM, for Gemini audio understanding. */
export function pcmSliceWav(pcm: Int16Array, startSec: number, endSec: number): Uint8Array {
  const a = Math.max(0, Math.floor(startSec * PCM_RATE)), b = Math.min(pcm.length, Math.floor(endSec * PCM_RATE));
  const slice = pcm.subarray(a, b);
  const bytes = new Uint8Array(44 + slice.length * 2);
  const v = new DataView(bytes.buffer);
  const w = (o: number, s: string) => { for (let k = 0; k < s.length; k++) bytes[o + k] = s.charCodeAt(k); };
  w(0, 'RIFF'); v.setUint32(4, 36 + slice.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, PCM_RATE, true);
  v.setUint32(28, PCM_RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, slice.length * 2, true);
  for (let k = 0; k < slice.length; k++) v.setInt16(44 + k * 2, slice[k]!, true);
  return bytes;
}
