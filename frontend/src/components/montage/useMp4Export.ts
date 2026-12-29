'use client';

/**
 * MP4 eksport — `@remotion/web-renderer` (github.com/remotion-dev/remotion).
 *
 * Video brauzerda (WebCodecs + mediabunny) real MP4 sifatida kodlanadi, keyin
 * foydalanuvchiga yuklab olinadi yoki ishchi papkaga (File System Access API)
 * saqlanadi. Server kerak emas — hech qanday fayl tashqariga chiqmaydi.
 */

import { useCallback, useRef, useState, type ComponentType } from 'react';
import { canRenderMediaOnWeb, renderMediaOnWeb } from '@remotion/web-renderer';
import { frameRange, type SyncAudio } from '@/lib/synchronized-timeline';
import type { StudioSfxTrack } from '@/lib/studio-effects';
import { checkExportImages, formatMp4Error } from '@/lib/mp4-export-diagnostics';
import {
  MontageComposition,
  aspectToSize,
  buildCompositionProps,
  type MontageFrameItem,
} from '@/components/montage/RemotionPreview';

export type ExportStage = 'idle' | 'checking' | 'rendering' | 'encoding' | 'saving' | 'done' | 'error';

export interface ExportProgress {
  stage: ExportStage;
  /** 0..1 */
  progress: number;
  renderedFrames: number;
  totalFrames: number;
  /** Taxminiy qolgan vaqt (sekund) */
  etaSec: number | null;
  message?: string;
}

export interface ExportInput {
  frames: MontageFrameItem[];
  audioTracks?: SyncAudio[];
  sfxTracks?: StudioSfxTrack[];
  width?: number;
  height?: number;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:5';
  subscribeReminder?: boolean;
  subtitles?: boolean;
  title?: string;
  fps?: number;
  /** Ishchi papka (File System Access API uchun ma'lumot sifatida) */
  workingFolder?: string;
}

export const FPS = 30;
export const PER_FRAME_SECONDS = 6;

/** Remotion `<Composition>` komponenti render vaqtida props'ni o'zi uzatadi */
const ExportComponent = MontageComposition as unknown as ComponentType<Record<string, unknown>>;

const INITIAL: ExportProgress = {
  stage: 'idle',
  progress: 0,
  renderedFrames: 0,
  totalFrames: 0,
  etaSec: null,
};

function safeName(title?: string): string {
  const base = (title ?? 'nurauto-video')
    .toLowerCase()
    .replace(/[^a-z0-9\u0400-\u04ff]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'nurauto-video'}-${new Date().toISOString().slice(0, 10)}.mp4`;
}

export function useMp4Export() {
  const [state, setState] = useState<ExportProgress>(INITIAL);
  const [url, setUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [sizeBytes, setSizeBytes] = useState<number>(0);
  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState((s) => ({ ...s, stage: 'idle', message: 'Bekor qilindi' }));
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSizeBytes(0);
    setFileName('');
    setState(INITIAL);
  }, []);

  /** Restore a previously verified, user-owned MP4 without re-rendering. */
  const restore = useCallback((blob: Blob, name: string) => {
    abortRef.current?.abort(); abortRef.current = null;
    if (!blob.size || blob.type !== 'video/mp4') throw new Error('MP4 formati noto‘g‘ri.');
    const next = URL.createObjectURL(blob);
    setUrl(previous => { if(previous) URL.revokeObjectURL(previous); return next; });
    setFileName(name); setSizeBytes(blob.size);
    setState({ ...INITIAL, stage: 'done', progress: 1, etaSec: 0, message: 'Bulutdagi video tiklandi.' });
  }, []);

  const start = useCallback(
    async (input: ExportInput): Promise<{ blob: Blob; fileName: string } | null> => {
      const frames = input.frames.filter(Boolean);
      if (frames.length === 0) {
        setState({ ...INITIAL, stage: 'error', message: 'Kadrlar yo\u2018q — sahnalarni yarating' });
        return null;
      }

      setUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setSizeBytes(0);

      const fps = input.fps ?? FPS;
      const totalFrames = Math.max(1, ...frames.map((frame) => {
        const range = frameRange(frame.startSec, frame.durationSec, fps);
        return range.from + range.durationInFrames;
      }));
      const size = aspectToSize(input.aspectRatio);
      const width = input.width ?? size.width;
      const height = input.height ?? size.height;

      setState({
        stage: 'checking',
        progress: 0,
        renderedFrames: 0,
        totalFrames,
        etaSec: null,
        message: 'Brauzer imkoniyatlari tekshirilmoqda…',
      });

      const controller = new AbortController();
      abortRef.current?.abort();
      abortRef.current = controller;
      try {
        const check = await canRenderMediaOnWeb({
          container: 'mp4',
          videoCodec: 'h264',
          audioCodec: 'aac',
          width,
          height,
        });

        if (controller.signal.aborted) return null;

        setState({
          stage: 'checking',
          progress: 0,
          renderedFrames: 0,
          totalFrames,
          etaSec: null,
          message: 'Rasm fayllari tekshirilmoqda…',
        });
        await checkExportImages([...frames, ...frames.flatMap(frame => frame.card ? [{ num: frame.num, src: frame.card.src }] : [])], controller.signal);
        if (controller.signal.aborted) return null;
        setState({
          stage: 'rendering',
          progress: 0,
          renderedFrames: 0,
          totalFrames,
          etaSec: null,
          message: 'Kadrlar render qilinmoqda…',
        });

        const startedAt = Date.now();
        const compositionProps = buildCompositionProps({
          frames,
          audioTracks: input.audioTracks,
          sfxTracks: input.sfxTracks,
          aspectRatio: input.aspectRatio,
          subscribeReminder: input.subscribeReminder,
          subtitles: input.subtitles ?? true,
          title: input.title,
        }) as unknown as Record<string, unknown>;
        const fallback = async () => {
          const { renderCanvasMp4 } = await import('./canvasMp4');
          return renderCanvasMp4(input, width, height, fps, totalFrames, controller.signal, (progress,message) => {
            if (!controller.signal.aborted) setState({stage:'rendering',progress,renderedFrames:Math.round(progress*totalFrames),totalFrames,etaSec:null,message});
          });
        };
        const renderRemotion = async () => {
        const result = await renderMediaOnWeb({
          inputProps: compositionProps,
          composition: {
            id: 'NurAutoMontage',
            component: ExportComponent,
            width,
            height,
            fps,
            durationInFrames: totalFrames,
            defaultProps: compositionProps,
          },
          container: 'mp4',
          videoCodec: 'h264',
          audioCodec: 'aac',
          videoBitrate: 'high',
          audioBitrate: 'high',
          muted: !input.audioTracks?.length && !input.sfxTracks?.length,
          licenseKey: process.env.NEXT_PUBLIC_REMOTION_LICENSE_KEY ?? null,
          signal: controller.signal,
          onProgress: (p) => {
            if (controller.signal.aborted) return;
            const elapsed = (Date.now() - startedAt) / 1000;
            const done = Math.max(p.renderedFrames ?? 0, Math.round((p.progress ?? 0) * totalFrames));
            const speed = done > 0 ? done / Math.max(elapsed, 0.001) : 0;
            const remaining = speed > 0 ? Math.max(totalFrames - done, 0) / speed : null;
            setState({
              stage: (p.progress ?? 0) >= 0.999 ? 'encoding' : 'rendering',
              progress: Math.min(Math.max(p.progress ?? 0, 0), 1),
              renderedFrames: done,
              totalFrames,
              etaSec: remaining != null ? Math.round(remaining) : null,
              message: (p.progress ?? 0) >= 0.999 ? 'MP4 kodlanmoqda…' : 'Kadrlar render qilinmoqda…',
            });
          },
        });

        return result.getBlob();
        };
        let blob: Blob;
        if (!check.canRender) blob = await fallback();
        else {
          try { blob = await renderRemotion(); }
          catch (e) { if (controller.signal.aborted) throw e; blob = await fallback(); }
        }
        if (controller.signal.aborted) return null;
        if (abortRef.current === controller) abortRef.current = null;
        const name = safeName(input.title);
        const objectUrl = URL.createObjectURL(blob);

        setUrl(objectUrl);
        setFileName(name);
        setSizeBytes(blob.size);
        setState((s) => ({
          ...s,
          stage: 'done',
          progress: 1,
          renderedFrames: totalFrames,
          etaSec: 0,
          message: 'Video tayyor — yuklab oling',
        }));

        return { blob, fileName: name };
      } catch (err) {
        const aborted = controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError');
        if (!aborted) console.error(formatMp4Error(err));
        if (abortRef.current !== controller) return null;
        abortRef.current = null;
        setState({
          stage: aborted ? 'idle' : 'error',
          progress: 0,
          renderedFrames: 0,
          totalFrames,
          etaSec: null,
          message: aborted ? 'Bekor qilindi' : formatMp4Error(err),
        });
        return null;
      }
    },
    [],
  );

  return { state, url, fileName, sizeBytes, start, cancel, reset, restore };
}

/** Blob'ni ishchi papkaga (foydalanuvchi tanlagan) saqlaydi */
export async function saveBlobToFolder(blob: Blob, fileName: string): Promise<'saved' | 'downloaded'> {
  type PickerWindow = Window & {
    showSaveFilePicker?: (opts: {
      suggestedName?: string;
      types?: Array<{ description: string; accept: Record<string, string[]> }>;
    }) => Promise<{ createWritable: () => Promise<{ write: (d: Blob) => Promise<void>; close: () => Promise<void> }> }>;
  };
  const w = window as PickerWindow;
  if (typeof w.showSaveFilePicker === 'function') {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: fileName,
        types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'saved';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'downloaded';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'downloaded';
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}

export function formatEta(sec: number | null): string {
  if (sec == null) return '—';
  if (sec < 60) return `${Math.max(Math.round(sec), 1)} s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m} daq ${String(s).padStart(2, '0')} s`;
}

