'use client';

// Browser-side MP4 export: Canvas2D frames + the voice track, encoded with mediabunny (WebCodecs).

import {
  AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeAudio,
  type AudioCodec,
} from 'mediabunny';
import type { CaptionWord, HorrorProject } from './types';
import { FPS, OUT_H, OUT_W } from './types';
import { analyzeVoice } from './lipsync';
import { projectDuration, renderFrame } from './render';

export interface ExportProgress { stage: 'prepare' | 'render' | 'finalize' | 'done'; progress: number; frame: number; totalFrames: number; message: string }

export async function exportHorrorMp4(
  project: Pick<HorrorProject, 'shots' | 'cast' | 'style'>,
  audio: { bytes: Uint8Array; mimeType: string },
  captions: CaptionWord[] | null,
  onProgress?: (p: ExportProgress) => void,
  signal?: AbortSignal,
  options?: {width:1280|1920;height:720|1080;fps:24|30},
): Promise<Blob> {
  if (typeof VideoEncoder === 'undefined') throw new Error('Brauzeringiz video kodlashni (WebCodecs) qo‘llab-quvvatlamaydi. Chrome yoki Edge ishlating.');
  const report = (p: ExportProgress) => onProgress?.(p);
  report({ stage: 'prepare', progress: 0, frame: 0, totalFrames: 0, message: 'Ovoz tahlil qilinmoqda…' });

  // decode once: AudioBuffer for the track, mouth curve for lipsync
  const AC = window.AudioContext;
  const ac = new AC();
  let audioBuffer: AudioBuffer;
  try { audioBuffer = await ac.decodeAudioData(audio.bytes.slice().buffer as ArrayBuffer); } finally { await ac.close().catch(()=>undefined); }
  const { mouth } = await analyzeVoice(audio.bytes, FPS);

  const audioCodec = await pickAudioCodec(audioBuffer.numberOfChannels, audioBuffer.sampleRate);
  const duration = Math.max(projectDuration(project.shots), audioBuffer.duration);
  const fps=options?.fps??FPS, width=options?.width??OUT_W, height=options?.height??OUT_H;
  const totalFrames = Math.max(1, Math.ceil(duration * fps));

  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D kontekst ochilmadi');

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const video = new CanvasSource(canvas, { codec: 'avc', quality: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: fps });
  const audioSource = new AudioBufferSource({ codec: audioCodec, bitrate: 128_000 });
  output.addAudioTrack(audioSource);
  await output.start();

  try {
    await audioSource.add(audioBuffer);
    audioSource.close();
    const started = performance.now();
    for (let i = 0; i < totalFrames; i += 1) {
      if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      const t = i / fps;
      renderFrame(ctx, project, t, mouth, captions, { width, height });
      await video.add(t, 1 / fps);
      if (i % 4 === 3) await new Promise<void>((r) => setTimeout(r, 0)); // keep the UI responsive
      if (i % 5 === 0 || i === totalFrames - 1) {
        const el = (performance.now() - started) / 1000;
        const eta = Math.round((el / (i + 1)) * (totalFrames - i - 1));
        report({ stage: 'render', progress: (i + 1) / totalFrames, frame: i + 1, totalFrames, message: `Kadr ${i + 1}/${totalFrames} · taxminan ${eta} s qoldi` });
      }
    }
    video.close();
    report({ stage: 'finalize', progress: 1, frame: totalFrames, totalFrames, message: 'MP4 yakunlanmoqda…' });
    await output.finalize();
  } catch (e) {
    try { await output.cancel(); } catch { /* ignore */ }
    throw e;
  }
  const buffer = target.buffer;
  if (!buffer) throw new Error('MP4 buffer bo‘sh');
  report({ stage: 'done', progress: 1, frame: totalFrames, totalFrames, message: 'Tayyor' });
  return new Blob([buffer], { type: 'video/mp4' });
}

async function pickAudioCodec(channels: number, sampleRate: number): Promise<AudioCodec> {
  const opts = { numberOfChannels: channels, sampleRate };
  if (await canEncodeAudio('aac', opts)) return 'aac';
  // MP4 also allows Opus; some players are picky but it is better than silent video.
  if (await canEncodeAudio('opus', opts)) return 'opus';
  throw new Error('Brauzeringiz AAC yoki Opus audio kodlashni qo‘llab-quvvatlamaydi. Chrome yoki Edge ning yangi versiyasidan foydalaning.');
}

