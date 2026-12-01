'use client';

/**
 * Montaj → huashu-motion paneli.
 *
 * github.com/alchaincyf/huashu-motion (MIT) dvigateli bilan film yasaydi:
 * GSAP timeline + OM.spring/OM.region, 8 motion tili, brauzerda MP4 render
 * (kadr → mediabunny/WebCodecs), `om studio` uchun tahrirlash sahifasi.
 */

import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  FileCode2,
  Loader2,
  Maximize2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useHuashuFilm, type HuashuFrameSource } from '@/lib/huashu/useHuashuFilm';
import { formatBytes, formatEta } from '@/components/montage/useMp4Export';

interface Props {
  title: string;
  format: '16:9' | '9:16' | '1:1' | '4:5';
  frames: HuashuFrameSource[];
  scriptText?: string;
  subscribeReminder: boolean;
  channel?: string;
}

export default function HuashuMotionPanel({
  title,
  format,
  frames,
  scriptText,
  subscribeReminder,
  channel,
}: Props) {
  const [fps, setFps] = useState(30);
  const [busy, setBusy] = useState(false);

  const film = useHuashuFilm({
    title,
    projectTitle: title,
    format,
    scenes: frames,
    scriptText,
    subscribeReminder,
    channel,
  });

  const stage = film.progress.stage;
  const rendering = stage === 'loading' || stage === 'rendering' || stage === 'encoding';
  const minutes = useMemo(() => Math.floor(film.totalSec / 60), [film.totalSec]);

  const run = async () => {
    if (frames.length === 0) {
      toast.error('Kadrlar yo‘q — avval sahna rejasini tuzing');
      return;
    }
    setBusy(true);
    const result = await film.render(fps);
    setBusy(false);
    if (result) toast.success(`MP4 tayyor — ${formatBytes(result.blob.size)}`, { duration: 5000 });
    else toast.error('Render amalga oshmadi');
  };

  return (
    <div className="space-y-4">
      {/* Sarlavha */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#facc15]">
            HUASHU-MOTION · MIT
          </p>
          <p className="text-[12.5px] text-[var(--text-secondary)]">
            GSAP timeline generatori: {film.size.width}×{film.size.height} · {frames.length} kadr ·{' '}
            {minutes} daq {Math.round(film.totalSec % 60)} s
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={film.openStudio}
            disabled={!film.previewUrl}
            className="btn-ghost-dark inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Maximize2 className="h-3.5 w-3.5" /> Studio’da tahrirlash
          </button>
          <button type="button" onClick={film.downloadHtml} className="btn-ghost-dark inline-flex items-center gap-1.5">
            <FileCode2 className="h-3.5 w-3.5" /> Film HTML
          </button>
          <button
            type="button"
            onClick={run}
            disabled={busy || rendering}
            className="btn-yellow inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {busy || rendering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            {rendering ? 'Render…' : 'huashu bilan yig‘ish'}
          </button>
        </div>
      </div>

      {/* Motion tilini tanlash */}
      <div>
        <p className="field-label">Motion tili (huashu-motion library)</p>
        <div className="flex flex-wrap gap-1.5">
          {film.styles.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => film.setStyle(s.id)}
              title={s.says}
              className={`rounded-lg border px-2.5 py-1.5 text-left transition ${
                film.style === s.id
                  ? 'border-[#facc15] bg-[#facc15]/10 text-white'
                  : 'border-[#232329] text-[var(--text-tertiary)] hover:border-[#3a3a42]'
              }`}
            >
              <span className="block text-[11px] font-bold">{s.label}</span>
              <span className="block text-[9.5px] opacity-70">{s.says}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Preview */}
      <div className="card overflow-hidden p-0">
        {film.previewUrl ? (
          <iframe
            key={film.previewUrl}
            src={film.previewUrl}
            title="huashu-motion preview"
            sandbox="allow-scripts allow-same-origin"
            className="block w-full border-0 bg-black"
            style={{ aspectRatio: `${film.size.width} / ${film.size.height}`, maxHeight: 520 }}
          />
        ) : (
          <div className="grid h-56 place-items-center text-[12px] text-[var(--text-tertiary)]">
            Film tayyorlanmoqda…
          </div>
        )}
      </div>

      {/* Render holati */}
      {rendering && (
        <div className="space-y-2 rounded-xl border border-[#facc15]/30 bg-[#facc15]/[0.05] p-3">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-white">{film.progress.message ?? 'Render…'}</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[#facc15]">{Math.round(film.progress.progress * 100)}%</span>
              <button type="button" onClick={film.cancel} className="text-[var(--text-tertiary)] hover:text-red-400">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#232329]">
            <div
              className="h-full rounded-full bg-[#facc15] transition-[width] duration-200"
              style={{ width: `${Math.max(film.progress.progress * 100, 2)}%` }}
            />
          </div>
          <p className="font-mono text-[10.5px] text-[var(--text-tertiary)]">
            {film.progress.frame}/{film.progress.totalFrames} kadr · qolgan ≈ {formatEta(film.progress.etaSec)}
          </p>
        </div>
      )}

      {stage === 'error' && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-[11.5px] text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {film.progress.message}
        </div>
      )}

      {/* Natija */}
      {film.mp4Url && stage === 'done' && (
        <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-3">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold text-emerald-300">
                huashu-motion film tayyor · {formatBytes(film.mp4Size)}
              </p>
              <p className="truncate font-mono text-[10.5px] text-[var(--text-tertiary)]">{film.mp4Name}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={film.mp4Url}
              download={film.mp4Name}
              className="btn-yellow inline-flex items-center gap-1.5 !py-1.5 text-[11.5px]"
            >
              <Download className="h-3.5 w-3.5" /> Yuklab olish
            </a>
            <button type="button" onClick={film.reset} className="btn-ghost-dark inline-flex items-center gap-1.5">
              Qayta render
            </button>
            <a
              href="https://github.com/alchaincyf/huashu-motion"
              target="_blank"
              rel="noreferrer"
              className="btn-ghost-dark inline-flex items-center gap-1.5"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Manba
            </a>
          </div>
          <video src={film.mp4Url} controls className="w-full rounded-lg border border-[#232329]" style={{ maxHeight: 260 }} />
        </div>
      )}

      {/* Sozlamalar / izoh */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#232329] bg-[#0c0c11] p-2.5 text-[11px] text-[var(--text-tertiary)]">
        <label className="inline-flex items-center gap-1.5">
          <Film className="h-3.5 w-3.5 text-[#facc15]" /> Kadr tezligi
          <select
            value={fps}
            onChange={(e) => setFps(Number(e.target.value))}
            className="rounded bg-[#141417] px-1.5 py-0.5 text-[11px] text-white"
          >
            <option value={24}>24 fps</option>
            <option value={30}>30 fps (tavsiya)</option>
            <option value={60}>60 fps (sekin render)</option>
          </select>
        </label>
        <span className="inline-flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5 text-[#facc15]" />
          Har {frames[0]?.durationSec ?? 6}s da yangi kadr · {subscribeReminder ? 'obuna eslatmasi 2×' : 'obuna eslatmasiz'}
        </span>
        <span className="ml-auto text-[10.5px] text-[var(--text-muted)]">
          Render brauzerda (WebCodecs) · hech narsa serverga chiqmaydi
        </span>
      </div>
    </div>
  );
}
