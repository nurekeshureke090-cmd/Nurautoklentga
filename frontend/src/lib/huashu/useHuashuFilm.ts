'use client';

/**
 * Montaj sahifasi uchun huashu-motion holati: film HTML, preview URL,
 * MP4 render jarayoni va yuklab olish/saqlash amallari.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HUASHU_ASPECT,
  HUASHU_STYLES,
  scenesFromFrames,
  type HuashuFilmInput,
  type HuashuLanguage,
} from './film';
import { createHuashuFilmBlobUrl, downloadStandaloneFilm, huashuFilmHtml } from './film-blob';
import { renderFilmToMp4, type FilmProgress } from './renderer';

export interface HuashuFrameSource {
  num: number;
  prompt: string;
  startSec: number;
  durationSec: number;
  act?: string;
  voiceText?: string;
}

export interface UseHuashuFilmArgs {
  title: string;
  projectTitle?: string;
  format: '16:9' | '9:16' | '1:1' | '4:5';
  scenes: HuashuFrameSource[];
  scriptText?: string;
  subscribeReminder?: boolean;
  channel?: string;
  accent?: string;
}

const INITIAL: FilmProgress = {
  stage: 'idle',
  progress: 0,
  frame: 0,
  totalFrames: 0,
  etaSec: null,
};

export function useHuashuFilm({
  title,
  projectTitle,
  format,
  scenes,
  scriptText,
  subscribeReminder,
  channel,
  accent = '#facc15',
}: UseHuashuFilmArgs) {
  const [style, setStyle] = useState<HuashuLanguage>('kinetic-type');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<FilmProgress>(INITIAL);
  const [mp4Url, setMp4Url] = useState<string | null>(null);
  const [mp4Name, setMp4Name] = useState('');
  const [mp4Size, setMp4Size] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);

  const totalSec = useMemo(
    () => scenes.reduce((acc, s) => acc + (s.durationSec || 6), 0),
    [scenes],
  );

  /** Film kiritmasi — sahnalar 6 sekundlik kadrlardan */
  const filmInput: HuashuFilmInput = useMemo(() => {
    const built = scenesFromFrames(
      scenes.map((s) => ({ ...s })),
      projectTitle ?? title,
    );
    const reminderAtSec = subscribeReminder && totalSec > 12 ? [totalSec * 0.42, totalSec * 0.68] : [];
    return {
      title: title || projectTitle || 'NurAuto film',
      subtitle: projectTitle,
      kicker: 'NURAUTO · HUASHU-MOTION',
      accent,
      aspect: format,
      style,
      scenes: built,
      endCard: subscribeReminder ? 'Obuna bo’ling' : 'NurAuto bilan yaratildi',
      channel,
      reminderAtSec,
    };
  }, [scenes, projectTitle, title, totalSec, subscribeReminder, accent, format, style, channel]);

  /** Preview URL (film o'zgarsa yangilanadi) */
  useEffect(() => {
    let cancelled = false;
    createHuashuFilmBlobUrl(filmInput)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        setPreviewUrl(url);
      })
      .catch(() => setPreviewUrl(null));
    return () => {
      cancelled = true;
    };
  }, [filmInput]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMp4Url((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMp4Name('');
    setMp4Size(0);
    setProgress(INITIAL);
  }, []);

  /** MP4 render (huashu-motion kadrlari → mediabunny) */
  const render = useCallback(
    async (fps = 30) => {
      reset();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const result = await renderFilmToMp4({
          input: filmInput,
          fps,
          signal: controller.signal,
          onProgress: (p) => setProgress(p),
        });
        const name = `${(title || projectTitle || 'nurauto-film')
          .toLowerCase()
          .replace(/[^a-z0-9\u0400-\u04ff]+/gi, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 48) || 'nurauto-film'}-huashu.mp4`;
        setMp4Url(URL.createObjectURL(result.blob));
        setMp4Name(name);
        setMp4Size(result.blob.size);
        setProgress((p) => ({ ...p, stage: 'done', progress: 1 }));
        return { blob: result.blob, name };
      } catch (err) {
        const aborted = err instanceof DOMException && err.name === 'AbortError';
        setProgress((p) => ({
          ...p,
          stage: aborted ? 'idle' : 'error',
          message: aborted
            ? 'Bekor qilindi'
            : `Render xatosi: ${err instanceof Error ? err.message : String(err)}`,
        }));
        return null;
      } finally {
        abortRef.current = null;
      }
    },
    [filmInput, reset, title, projectTitle],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setProgress((p) => ({ ...p, stage: 'idle', message: 'Bekor qilindi' }));
  }, []);

  const downloadHtml = useCallback(async () => {
    await downloadStandaloneFilm(filmInput, title || projectTitle || 'nurauto-film');
  }, [filmInput, title, projectTitle]);

  /** `om studio` uchun faylni yangi oynada ochish (studio?film=<blob>) */
  const openStudio = useCallback(() => {
    if (!previewUrl) return;
    const html = huashuFilmHtml(filmInput);
    try {
      sessionStorage.setItem('nurauto_huashu_film', html);
    } catch {}
    window.open('/dashboard/montage/studio', '_blank', 'noopener');
  }, [filmInput, previewUrl]);

  return {
    style,
    setStyle,
    styles: HUASHU_STYLES,
    size: HUASHU_ASPECT[format],
    totalSec,
    previewUrl,
    progress,
    mp4Url,
    mp4Name,
    mp4Size,
    render,
    cancel,
    reset,
    downloadHtml,
    openStudio,
    filmInput,
  };
}
