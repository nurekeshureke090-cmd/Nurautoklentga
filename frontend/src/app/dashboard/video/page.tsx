'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Camera,
  Check,
  Clapperboard,
  Download,
  Film,
  Loader2,
  Music,
  Play,
  RefreshCw,
  Settings2,
  Sparkles,
  TriangleAlert,
  Wand2,
} from 'lucide-react';
import { videoApi, videoFileUrl, audioFileUrl, imageFileUrl, jobsApi, waitForJob } from '@/lib/api';
import type { ImagePart, StoredVideo, VideoGenerationResponse, VideoPartInput, VideoResolution } from '@/types';
import { usePipeline } from '@/context/PipelineContext';
import StepHeader from '@/components/dashboard/StepHeader';
import NextStepCard from '@/components/dashboard/NextStepCard';
import { ACCENTS } from '@/components/dashboard/accents';
import VideoLoader from '@/components/animations/VideoLoader';
import RemotionPreview from '@/components/montage/RemotionPreview';
import { useMp4Export } from '@/components/montage/useMp4Export';
import { buildSynchronizedTimeline, measureAudioDuration, scriptSignature, type SyncTimeline } from '@/lib/synchronized-timeline';
import { uz } from '@/lib/translations';

const t = uz.video;
const PINK = ACCENTS.pink;
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

const RESOLUTIONS: Array<{ value: VideoResolution; label: string; hint: string; badge: string }> = [
  { value: '1920x1080', label: '1080p · 16:9', hint: t.res1080, badge: 'HD' },
  { value: '1280x720', label: '720p · 16:9', hint: t.res720, badge: 'SD' },
  { value: '1080x1920', label: '1080x1920 · 9:16', hint: t.resShort, badge: 'Shorts' },
];

const FPS_OPTIONS: Array<{ value: number; label: string; hint: string }> = [
  { value: 30, label: '30 fps', hint: t.fps30 },
  { value: 60, label: '60 fps', hint: t.fps60 },
  { value: 24, label: '24 fps', hint: t.fps24 },
];

const partLabels: Record<string, string> = {
  intro: uz.script.parts.intro,
  story_1: uz.script.parts.story_1,
  story_2: uz.script.parts.story_2,
  story_3: uz.script.parts.story_3,
  conclusion: uz.script.parts.conclusion,
  outro: uz.script.parts.outro,
};

function formatSize(bytes: number): string {
  if (!bytes) return '0 MB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds: number): string {
  if (!seconds) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** Qism kadrlari (orqaga moslik: shots bo'lmasa imageUrl) */
function shotsOfPart(part: ImagePart): string[] {
  if (part.shots?.length) return part.shots;
  return part.imageUrl ? [part.imageUrl] : [];
}

/** Segment sonini boshqarish: maksimum 12 kadr, ortiqchasi bir tekis tanlanadi */
const MAX_SHOTS_PER_PART = 12;

function pickShots(shots: string[]): string[] {
  if (shots.length <= MAX_SHOTS_PER_PART) return shots;
  const step = shots.length / MAX_SHOTS_PER_PART;
  return Array.from({ length: MAX_SHOTS_PER_PART }, (_, i) => shots[Math.floor(i * step)]!);
}

function downloadFile(url: string, name: string) {
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

interface SavedVideosCardProps {
  stored: StoredVideo[];
  loading: boolean;
  openUrl: string | null;
  onToggle: (url: string) => void;
  onRefresh: () => void;
}

/** Serverda saqlangan videolar — qayta ko'rish va yuklab olish */
function SavedVideosCard({ stored, loading, openUrl, onToggle, onRefresh }: SavedVideosCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 }}
      className="card"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="section-eyebrow mb-0">{t.savedTitle}</p>
          <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">{t.savedDesc}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {stored.length > 0 && (
            <span className="badge badge-neutral text-[10px]">
              {stored.length} {t.savedCount}
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="btn btn-ghost btn-sm"
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">{loading ? t.savedLoading : t.savedRefresh}</span>
          </button>
        </div>
      </div>

      {stored.length === 0 ? (
        <p className="mt-4 text-[12px] text-[var(--text-muted)]">
          {loading ? t.savedLoading : t.savedEmpty}
        </p>
      ) : (
        <div className="mt-4 space-y-2.5">
          {stored.slice(0, 8).map((item) => (
            <div key={item.name} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <div className="flex items-center gap-3">
                <Film size={15} style={{ color: PINK }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-white">{item.name}</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    {formatSize(item.size)} · {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggle(item.url)}
                    className="btn btn-ghost btn-sm"
                  >
                    <Play size={12} /> {openUrl === item.url ? t.savedClose : t.savedOpen}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile(videoFileUrl(item.url), item.name)}
                    className="btn btn-ghost btn-sm"
                    aria-label={t.download}
                  >
                    <Download size={13} />
                  </button>
                </div>
              </div>

              {openUrl === item.url && (
                <video
                  controls
                  playsInline
                  preload="metadata"
                  src={videoFileUrl(item.url)}
                  className="mt-3 aspect-video w-full bg-black"
                  style={{ colorScheme: 'dark', borderRadius: 10 }}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

export default function VideoStudioPage() {
  const { script, voiceover, image, video, setVideo, setImage } = usePipeline();

  const [resolution, setResolution] = useState<VideoResolution>('1920x1080');
  const [fps, setFps] = useState(30);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [timeline, setTimeline] = useState<SyncTimeline | null>(null);
  const [timelineError, setTimelineError] = useState('');
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [localResult, setLocalResult] = useState(false);
  const browserExport = useMp4Export();

  // Serverda saqlangan videolar (GET /video/list)
  const [stored, setStored] = useState<StoredVideo[]>([]);
  const [storedLoading, setStoredLoading] = useState(false);
  const [openStored, setOpenStored] = useState<string | null>(null);

  const loadStored = useCallback(async () => {
    setStoredLoading(true);
    try {
      setStored(await videoApi.list());
    } catch {
      setStored([]);
    } finally {
      setStoredLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStored();
  }, [loadStored]);

  const hasVoiceover = !!voiceover?.parts?.length;
  const hasImages = !!image?.images?.length;

  useEffect(() => {
    let cancelled = false;
    setTimeline(null);
    setTimelineError('');
    setTimelineLoading(false);
    if (!script || !voiceover || !image) return;
    setTimelineLoading(true);
    void buildSynchronizedTimeline(script, voiceover, image, measureAudioDuration, audioFileUrl, imageFileUrl)
      .then((result) => { if (!cancelled) setTimeline(result); })
      .catch((err) => { if (!cancelled) setTimelineError(err instanceof Error ? err.message : String(err)); })
      .finally(() => { if (!cancelled) setTimelineLoading(false); });
    return () => { cancelled = true; };
  }, [script, voiceover, image]);

  /** Part-by-part media pairing shown in the assets table */
  const pairs = useMemo(() => {
    const audioByPart = new Map<number, string>();
    voiceover?.parts?.forEach((p) => audioByPart.set(p.part, p.audioUrl ?? ''));
    const shotsByPart = new Map<number, string[]>();
    image?.images?.forEach((p) => {
      const shots = shotsOfPart(p);
      if (shots.length) shotsByPart.set(p.part, shots);
    });

    const partNumbers = script?.structure.map((p) => p.part) ?? [];
    return partNumbers.map((part) => ({
      part,
      label: partLabels[script?.structure.find((p) => p.part === part)?.type ?? ''] ?? `${uz.image.partLabel} ${part}`,
      timecode: script?.structure.find((p) => p.part === part)?.timecode ?? '',
      audioUrl: audioByPart.get(part),
      imageUrl: shotsByPart.get(part)?.[0],
      shots: shotsByPart.get(part) ?? [],
    }));
  }, [script, voiceover, image]);

  const missing = useMemo(
    () => ({
      audio: pairs.filter((p) => !p.audioUrl).length,
      image: pairs.filter((p) => !p.imageUrl).length,
    }),
    [pairs]
  );

  const handleGenerate = useCallback(async () => {
    if (!script || !timeline) {
      setError(timelineError || 'Ssenariy, ovoz va rasmlarni tekshiring.');
      return;
    }
    setGenerating(true);
    setError('');
    const [width, height] = resolution.split('x').map(Number);
    try {
      const result = await browserExport.start({
        frames: timeline.frames, audioTracks: timeline.audio, fps,
        aspectRatio: resolution === '1080x1920' ? '9:16' : '16:9',
        width, height, title: script.title, subtitles: false,
      });
      if (result) {
        const videoUrl = URL.createObjectURL(result.blob);
        setVideo({ scriptSignature: scriptSignature(script), videoPath: '', videoUrl, size: result.blob.size, duration: timeline.durationSec, parts: script.structure.length, shots: timeline.frames.length, resolution, generatedAt: new Date().toISOString() });
        setLocalResult(true);
        toast.success('Ovozli MP4 tayyor. Uni qurilmangizga yuklab oling.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : uz.errors.videoFailed);
    } finally { setGenerating(false); }
  }, [script, timeline, timelineError, resolution, fps, browserExport, setVideo]);

  const handleDownload = useCallback(async () => {
    if (!video) return;
    setDownloading(true);
    try {
      downloadFile(videoFileUrl(video.videoUrl), `nurauto-video-${video.resolution}.mp4`);
    } finally {
      setDownloading(false);
    }
  }, [video]);

  if (generating) {
    const progress = browserExport.state;
    return (
      <div>
        <VideoLoader title={t.generating} desc={progress.message || t.generatingDesc} parts={script?.structure.length ?? 0} />
        {progress.totalFrames > 0 && (
          <p role="status" className="text-center text-sm text-white">
            {Math.round(progress.progress * 100)}% · {progress.renderedFrames}/{progress.totalFrames} kadr
          </p>
        )}
        <div className="mt-4 text-center"><button type="button" className="btn btn-secondary" onClick={browserExport.cancel}>Bekor qilish</button></div>
      </div>
    );
  }

  if (localResult && browserExport.url) {
    return (
      <div className="max-w-4xl space-y-5">
        <StepHeader kicker="VIDEO · TAYYOR" step="09" color={PINK} title={script?.title ?? 'Video'} desc="Ovoz va kadrlar brauzerda yig‘ildi" />
        <video controls playsInline src={browserExport.url} className="aspect-video w-full rounded-xl bg-black" />
        <div className="flex flex-wrap gap-3">
          <a className="btn btn-primary" href={browserExport.url} download={browserExport.fileName}>MP4 yuklab olish</a>
          <Link href="/dashboard/upload" className="btn btn-secondary">YouTube yuklashga o‘tish</Link>
          <button className="btn btn-secondary" onClick={() => { setLocalResult(false); setVideo(null); browserExport.reset(); }}>← Orqaga</button>
        </div>
        <p className="text-sm text-amber-200">Video vaqtincha shu brauzer oynasida. Yangilash yoki oynani yopishdan oldin MP4 ni yuklab oling.</p>
      </div>
    );
  }

  // ── Result: assembled video ──
  if (video) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl space-y-6">
        <StepHeader
          kicker={`${t.step9} · ${t.resultTitle}`}
          step="09"
          color={PINK}
          title={script?.title ?? t.studioTitle}
          desc={`${formatSize(video.size)} · ${video.resolution} · ${formatDuration(video.duration)}`}
          actions={
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
              <motion.button onClick={handleDownload} whileTap={{ scale: 0.95 }} className="btn btn-secondary btn-sm" disabled={downloading}>
                {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                {t.download}
              </motion.button>
              <button onClick={() => setVideo(null)} className="btn btn-ghost btn-sm">
                ← {t.newVideo}
              </button>
            </div>
          }
        />

        {(!script || !video.scriptSignature || video.scriptSignature !== scriptSignature(script)) && (
          <p role="alert" className="rounded-lg border border-amber-500/30 p-3 text-sm text-amber-200">Bu video hozirgi ssenariyga bog‘langani tasdiqlanmagan. Avval videoni tekshiring yoki yangisini yig‘ing.</p>
        )}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="card card-gradient-border overflow-hidden"
        >
          <video
            controls
            playsInline
            preload="metadata"
            src={videoFileUrl(video.videoUrl)}
            className="aspect-video w-full bg-black"
            style={{ colorScheme: 'dark', borderRadius: 12 }}
          />

          <div className="mt-4 grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
            {[
              { value: String(video.parts), label: t.statParts },
              { value: String(video.shots ?? '—'), label: uz.image.shotsCount },
              { value: formatSize(video.size), label: t.statSize },
              { value: video.resolution, label: t.statResolution },
              { value: 'FFmpeg', label: t.statEngine },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="tabular text-[18px] font-[800] text-white">{stat.value}</p>
                <p className="stat-label">{stat.label}</p>
              </div>
            ))}
          </div>
        </motion.div>

        <NextStepCard
          color={ACCENTS.red}
          icon={<Sparkles size={19} />}
          title={`${t.nextStep} 🎬`}
          desc={t.nextStepDesc}
          cta={t.upload}
          href="/dashboard/upload"
          delay={0.35}
        />
      </motion.div>
    );
  }

  // ── Missing prerequisites ──
  if (!hasVoiceover || !hasImages) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
        <StepHeader
          kicker={`${t.step9} · ${t.studio}`}
          step="09"
          color={PINK}
          title={t.studioTitle}
          desc={t.studioDesc}
        />
        <div className="card py-16 text-center">
          <div className="mb-4 text-4xl">🎬</div>
          <p className="mb-6 text-[14px] text-[var(--text-secondary)]">{t.noAssets}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/dashboard/audio" className={`btn ${hasVoiceover ? 'btn-ghost' : 'btn-secondary'}`}>
              🎙️ {t.goAudio}
            </Link>
            <Link href="/dashboard/image" className={`btn ${hasImages ? 'btn-ghost' : 'btn-secondary'}`}>
              🎥 {uz.image.studioTitle}
            </Link>
          </div>
        </div>

        {/* Asset yo'q bo'lsa ham saqlangan videolar ko'rinib tursin */}
        <SavedVideosCard
          stored={stored}
          loading={storedLoading}
          openUrl={openStored}
          onToggle={(url) => setOpenStored(openStored === url ? null : url)}
          onRefresh={loadStored}
        />
      </motion.div>
    );
  }

  // ── Setup ──
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl space-y-6">
      <StepHeader
        kicker={`${t.step9} · ${t.studio}`}
        step="09"
        color={PINK}
        title={t.studioTitle}
        desc={t.studioDesc}
      />

      {(error || browserExport.state.stage === 'error') && (
        <div role="alert" className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">
          {error || browserExport.state.message}
        </div>
      )}

      {timelineLoading && <p className="text-sm text-violet-200">Ovoz fayllari va davomiylik tekshirilmoqda…</p>}
      {timelineError && <div role="alert" className="rounded-xl border border-amber-500/30 p-4 text-sm text-amber-200">{timelineError} <Link href="/dashboard/image" className="underline">Rasm studiyasiga o‘tish</Link></div>}
      {timeline && (
        <div className="card space-y-3">
          <p className="text-sm text-violet-200">Ssenariy va ovoz qismlar bo‘yicha tekshirildi. Har qismdagi kadrlar shu qism ovozining haqiqiy davomiyligiga teng taqsimlanadi; aniq gapga mosligini ko‘rib chiqing.</p>
          <RemotionPreview frames={timeline.frames} audioTracks={timeline.audio} aspectRatio={resolution === '1080x1920' ? '9:16' : '16:9'} subtitles={false} title={script?.title} />
        </div>
      )}
      {/* Asset pairing */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.06 }}
        className="card"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="section-eyebrow mb-0">{t.assetsTitle}</p>
            <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">{t.assetsDesc}</p>
          </div>
          <span className="badge badge-neutral text-[10px]">{pairs.length} {uz.image.imagesCount}</span>
        </div>

        <div className="mt-4 space-y-2.5">
          {pairs.map((pair, index) => (
            <motion.div
              key={pair.part}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.08 + index * 0.04 }}
              className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
            >
              <span
                className="step-num"
                style={{ background: `${PINK}1f`, color: PINK, border: `1px solid ${PINK}38` }}
              >
                {String(pair.part).padStart(2, '0')}
              </span>

              {pair.imageUrl && !pair.imageUrl.startsWith('data:video/') && <img src={imageFileUrl(pair.imageUrl)} alt={`${pair.part}-qism kadri`} className="h-12 w-20 rounded object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-white">{pair.label}</p>
                {pair.timecode && <p className="font-mono text-[11px] text-[var(--text-muted)]">{pair.timecode}</p>}
              </div>

              <div className="flex items-center gap-2">
                {pair.audioUrl ? (
                  <span className="badge badge-success text-[10px]">
                    <Music size={11} /> {t.audio}
                  </span>
                ) : (
                  <span className="badge badge-danger text-[10px]">
                    <TriangleAlert size={11} /> {t.missingAudio}
                  </span>
                )}
                {pair.imageUrl ? (
                  <span
                    className="badge badge-purple text-[10px]"
                    style={{ maxWidth: 110, overflow: 'hidden' }}
                  >
                    <Camera size={11} /> {pair.shots.length} {t.shotsCount}
                  </span>
                ) : (
                  <span className="badge badge-danger text-[10px]">
                    <TriangleAlert size={11} /> {t.missingImage}
                  </span>
                )}
                {pair.imageUrl && !pair.imageUrl.startsWith('data:') && pair.audioUrl && (
                  <Check size={14} className="text-emerald-400" />
                )}
              </div>
            </motion.div>
          ))}
        </div>
        {image && !image.sourceKind && !image.sceneProjectId && !image.sceneFrames && script && pairs.length > 0 && pairs.every((pair) => pair.imageUrl) && (
          <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs text-amber-200">
            <p>Eski rasmlarning manbasi belgilanmagan. Qayta yaratmasdan ishlatish uchun har bir qism va uning barcha kadrlarini Rasm studiyasida tekshiring.</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
              if (window.confirm('Barcha mavjud kadrlar aynan shu ssenariyning ko‘rsatilgan qismlariga mos va tartibi to‘g‘ri ekanini tasdiqlaysizmi?')) {
                setImage({ ...image, sourceKind: 'script', scriptSignature: scriptSignature(script), complete: true });
              }
            }}>Tekshirdim — shu ssenariyga bog‘lash</button>
          </div>
        )}
      </motion.div>

      {/* Render settings */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12 }}
        className="card space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <Settings2 size={16} style={{ color: PINK }} />
          <div>
            <p className="section-eyebrow mb-0">{t.settings}</p>
            <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">{t.settingsDesc}</p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">{t.resolution}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {RESOLUTIONS.map((option) => {
              const active = resolution === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setResolution(option.value)}
                  aria-pressed={active}
                  className="rounded-xl border p-3 text-left transition-all"
                  style={
                    active
                      ? { borderColor: `${PINK}55`, background: `${PINK}0f` }
                      : { borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }
                  }
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-white">{option.label}</span>
                    <span className="badge badge-neutral text-[9px]">{option.badge}</span>
                    {active && <Check size={13} style={{ color: PINK }} />}
                  </div>
                  <p className="text-[11px] leading-[1.45] text-[var(--text-tertiary)]">{option.hint}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">{t.fps}</p>
          <div className="grid grid-cols-3 gap-2">
            {FPS_OPTIONS.map((option) => {
              const active = fps === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFps(option.value)}
                  aria-pressed={active}
                  className="btn btn-sm justify-center"
                  style={
                    active
                      ? { background: `${PINK}14`, border: `1px solid ${PINK}55`, color: '#fff' }
                      : { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </motion.div>

      {/* Saqlangan videolar (server diskida) */}
      <SavedVideosCard
        stored={stored}
        loading={storedLoading}
        openUrl={openStored}
        onToggle={(url) => setOpenStored(openStored === url ? null : url)}
        onRefresh={loadStored}
      />

      {/* Generate */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.18 }}
        className="card card-gradient-border"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="section-eyebrow mb-1">{script?.title}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="badge badge-neutral text-[10px]">{pairs.length} {uz.image.imagesCount}</span>
              <span className="badge badge-neutral text-[10px]">{t.estimate}: {t.estimateValue}</span>
              <span className="badge badge-neutral text-[10px]">{t.engine}: brauzer</span>
              <span
                className="badge text-[10px]"
                style={{ background: `${PINK}14`, border: `1px solid ${PINK}33`, color: PINK }}
              >
                <Wand2 size={11} /> {resolution} · {fps}fps
              </span>
            </div>
          </div>

          <motion.button
            onClick={handleGenerate}
            disabled={!timeline || timelineLoading}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="btn btn-primary min-h-[48px] w-full sm:w-auto"
          >
            <Clapperboard size={17} /> {t.generate}
          </motion.button>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <Film size={11} /> MP4 qurilmangizda WebCodecs bilan yig‘iladi; tayyor bo‘lgach yuklab oling.
        </p>
      </motion.div>
    </motion.div>
  );
}
