'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  AlignLeft,
  Check,
  ExternalLink,
  FileVideo,
  Globe,
  LayoutDashboard,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Tag,
  TriangleAlert,
  Type,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import { usePipeline } from '@/context/PipelineContext';
import StepHeader from '@/components/dashboard/StepHeader';
import NextStepCard from '@/components/dashboard/NextStepCard';
import { ACCENTS } from '@/components/dashboard/accents';
import UploadLoader from '@/components/animations/UploadLoader';
import UploadReviewModal from '@/components/dashboard/UploadReviewModal';
import { videoFileUrl, imageFileUrl, aiApi, type UploadProgressInfo } from '@/lib/api';
import { uz } from '@/lib/translations';
import { metadataFromScript, metadataFromFilename } from '@/lib/upload-metadata';
import { scriptSignature } from '@/lib/synchronized-timeline';
import type { PrivacyStatus } from '@/types';

const t = uz.upload;
const RED = ACCENTS.red;
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

const MAX_TITLE = 100;
const MAX_DESC = 5000;
// Yuklash to'g'ridan-to'g'ri brauzerdan Google'ga boradi — backend hajm limiti yo'q.
// Cheklov faqat YouTube'ning o'z limiti (256 GB).
const MAX_SIZE = 256 * 1024 * 1024 * 1024;

const ALLOWED_TYPES = [
  'video/mp4',
  'video/mpeg',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
  'video/webm',
  'video/ogg',
];

const PRIVACY_OPTIONS: Array<{ value: PrivacyStatus; label: string; hint: string; icon: typeof Globe }> = [
  { value: 'private', label: 'Shaxsiy', hint: t.privacyPrivate, icon: Lock },
  { value: 'unlisted', label: "Ro'yxatdan tashqari", hint: t.privacyUnlisted, icon: Link2 },
  { value: 'public', label: 'Ommaviy', hint: t.privacyPublic, icon: Globe },
];

function formatSize(bytes: number): string {
  if (!bytes) return '0 MB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function UploadStudioPage() {
  const { video, script, thumbnail, upload, setUpload, youtubeChannel } = usePipeline();

  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setFileUrl(null); return; }
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [privacy, setPrivacy] = useState<PrivacyStatus>('private');
  const [uploading, setUploading] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [metadataBusy, setMetadataBusy] = useState(false);
  const metadataSource = useRef('');
  const [progress, setProgress] = useState<UploadProgressInfo | null>(null);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  /** ETA hisoblagich: progress hodisalari orasidagi tezlikdan qolgan vaqtni baholaydi */
  const etaRef = useRef<{ lastTime: number; lastLoaded: number }>({ lastTime: 0, lastLoaded: 0 });
  const onUploadProgress = useCallback((info: UploadProgressInfo) => {
    setProgress(info);
    const now = Date.now();
    const ref = etaRef.current;
    if (info.phase === 'uploading' && ref.lastTime > 0 && info.loaded > ref.lastLoaded) {
      const elapsed = (now - ref.lastTime) / 1000;
      if (elapsed > 0) {
        const speed = (info.loaded - ref.lastLoaded) / elapsed; // bayt/sek
        if (speed > 0) {
          const remaining = Math.round((info.total - info.loaded) / speed);
          setEtaSeconds((prev) => (prev == null ? remaining : Math.round(prev * 0.6 + remaining * 0.4)));
        }
      }
    }
    if (info.phase !== 'uploading') setEtaSeconds(null);
    ref.lastTime = now;
    ref.lastLoaded = info.loaded;
  }, []);

  const sourceName = file ? 'Kompyuter' : video ? 'Video studiya' : '—';
  const scriptMatchesVideo = Boolean(!file && video?.scriptSignature && script && video.scriptSignature === scriptSignature(script));

  metadataSource.current = file ? `file:${file.name}:${file.size}:${file.lastModified}` : scriptMatchesVideo && script ? `script:${scriptSignature(script)}` : '';

  const effectiveTitle = title.trim() || (scriptMatchesVideo ? script?.title : '') || '';
  const canUpload = (video || file) && effectiveTitle.length > 0 && !uploading;

  // Only automatically managed fields may change when the source changes.
  // Once a field has been edited by the user, even clearing it is intentional.
  const touched = useRef({ title: false, description: false, tags: false });
  useEffect(() => {
    const draft = file ? metadataFromFilename(file.name) : scriptMatchesVideo && script ? metadataFromScript(script) : null;
    if (!draft) {
      if (!touched.current.title) setTitle('');
      if (!touched.current.description) setDescription('');
      if (!touched.current.tags) setTags([]);
      return;
    }
    if (!touched.current.title) setTitle(draft.title);
    if (!touched.current.description) setDescription(draft.description);
    if (!touched.current.tags) setTags(draft.tags);
  }, [file, scriptMatchesVideo, script]);

  const fillFromScript = useCallback(() => {
    if (!script || !scriptMatchesVideo) {
      toast.error('Ssenariy ushbu videoga tegishli ekani tasdiqlanmagan.');
      return;
    }
    const draft = metadataFromScript(script);
    if (!touched.current.title) setTitle(draft.title);
    if (!touched.current.description) setDescription(draft.description);
    if (!touched.current.tags) setTags(draft.tags);
    toast.success('Tahrirlanmagan maydonlar ssenariydan to‘ldirildi.');
  }, [script, scriptMatchesVideo]);

  const improveMetadata = async () => {
    if (!script || !scriptMatchesVideo || metadataBusy) return;
    if (!window.confirm('Ssenariy matni Experiential Labs’ga yuboriladi. Bu so‘rov pullik bo‘lishi mumkin. Davom etilsinmi?')) return;
    const source = metadataSource.current;
    setMetadataBusy(true);
    try {
      const result = await aiApi.uploadMetadata(script.title.slice(0, 200), script.structure.map(p => p.audio || p.content || '').join('\n').slice(0, 20000));
      if (metadataSource.current !== source) { toast.error('Video o‘zgargani uchun AI natijasi qo‘llanmadi.'); return; }
      if (!touched.current.title) setTitle(result.title);
      if (!touched.current.description) setDescription(result.description);
      if (!touched.current.tags) setTags(result.tags);
      toast.success('AI ma’lumotlari tayyor. Tekshirib chiqing.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'AI metadata yaratib bo‘lmadi.'); }
    finally { setMetadataBusy(false); }
  };

  const onPickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null;
    if (!picked) return;
    if (!ALLOWED_TYPES.includes(picked.type)) {
      toast.error(t.invalidType);
      return;
    }
    if (picked.size > MAX_SIZE) {
      toast.error(t.tooLarge);
      return;
    }
    setFile(picked);
  };

  const addTag = () => {
    const value = tagDraft.trim().replace(/,+$/, '');
    if (!value) return;
    if (tags.includes(value)) {
      setTagDraft('');
      return;
    }
    if (tags.length >= 12) {
      toast.error('Ko\u2019pi bilan 12 ta belgi');
      return;
    }
    touched.current.tags = true;
    setTags((prev) => [...prev, value]);
    setTagDraft('');
  };

  const runUpload = useCallback(async () => {
    setReviewOpen(false);
    if (!canUpload) return;
    if (!youtubeChannel) {
      toast.error(t.notConnected);
      return;
    }

    // Backendda yig'ilgan video brauzerga bir marta olinadi, so'ng to'g'ridan-to'g'ri
    // Google'ga yuklanadi (resumable, chunked) — Cloudflare timeoutiga tushmaydi.
    setUploading(true);
    setError('');
    setProgress(null);
    setEtaSeconds(null);
    etaRef.current = { lastTime: 0, lastLoaded: 0 };
    const toastId = toast.loading(`${t.uploading}...`);
    try {
      let uploadFile = file;
      if (!uploadFile && video) {
        const url = videoFileUrl(video.videoUrl);
        const response = await fetch(url).catch(() => null);
        if (response?.ok) {
          const blob = await response.blob();
          uploadFile = new File([blob], 'nurauto-video.mp4', { type: 'video/mp4' });
        } else {
          // Video fayli serverda topilmadi — bo'sh joylovchi yuborish YouTube'da
          // baribir xatolik beradi, shuning uchun aniq xabar ko'rsatamiz.
          throw new Error(uz.errors.noVideoForUpload);
        }
      }
      if (!uploadFile) throw new Error(uz.errors.noVideoForUpload);

      const { uploadApi } = await import('@/lib/api');
      const result = await uploadApi.upload(
        uploadFile,
        {
          title: effectiveTitle,
          description: description.trim(),
          privacyStatus: privacy,
          tags: tags.length > 0 ? tags : undefined,
        },
        onUploadProgress
      );
      setUpload(result);

      // Oblojka YouTube'da alohida so'rov bilan qo'yiladi — video
      // yuklangandan keyin. Qo'yilmasa ham video joyida qoladi.
      const vid = result.id || (result.url ? result.url.split('v=')[1]?.slice(0, 11) : '');
      if (vid && thumbnail?.imageUrl) {
        toast.loading('Oblojka qo\'yilmoqda...', { id: toastId });
        try {
          const { youtubeApi } = await import('@/lib/api');
          const thumbRes = await youtubeApi.setThumbnail(vid, thumbnail.imageUrl);
          if (!thumbRes.success) {
            toast.success(`Video yuklandi ✓ (oblojka: ${thumbRes.message ?? 'qo\'yilmadi'})`, { id: toastId });
          } else {
            toast.success('Video va oblojka yuklandi ✓', { id: toastId });
          }
        } catch {
          toast.success('Video yuklandi ✓ (oblojka qo\'yilmadi)', { id: toastId });
        }
      } else {
        toast.success(result.url ? 'Video yuklandi ✓' : 'Video yuklandi', { id: toastId });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : uz.errors.uploadFailed;
      setError(message);
      toast.error(message, { id: toastId });
    } finally {
      setUploading(false);
    }
  }, [canUpload, youtubeChannel, file, video, effectiveTitle, description, privacy, tags, setUpload, onUploadProgress]);

  // ── Uploading ──
  if (uploading) {
    return (
      <UploadLoader
        title={t.uploading}
        desc={t.uploadingDesc}
        progress={progress?.percent ?? 0}
        phase={progress?.phase}
        etaSeconds={etaSeconds}
      />
    );
  }

  // ── Result ──
  if (upload) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
        <StepHeader
          kicker={`${t.step10} · ${t.resultTitle}`}
          step="10"
          color={RED}
          title={upload.title}
          desc={upload.uploadDate ? new Date(upload.uploadDate).toLocaleString('uz-UZ') : undefined}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {upload.url && (
                <a href={upload.url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                  <ExternalLink size={14} /> {t.openOnYoutube}
                </a>
              )}
              <button onClick={() => setUpload(null)} className="btn btn-ghost btn-sm">
                ← {t.newUpload}
              </button>
            </div>
          }
        />

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="card card-gradient-border"
        >
          <div className="flex items-center justify-between gap-4">
            <p className="section-eyebrow mb-0">{t.resultTitle}</p>
            <span
              className="icon-chip"
              style={{ backgroundColor: `${ACCENTS.emerald}1f`, color: ACCENTS.emerald, border: `1px solid ${ACCENTS.emerald}38` }}
            >
              <Check size={18} />
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
            {[
              { value: file ? formatSize(file.size) : video ? formatSize(video.size) : '—', label: t.statSize },
              {
                value:
                  PRIVACY_OPTIONS.find((p) => p.value === upload.privacyStatus)?.label ?? upload.privacyStatus,
                label: t.statPrivacy,
              },
              { value: sourceName, label: t.statEngine },
              { value: youtubeChannel?.channelName ?? 'YouTube', label: 'Kanal' },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="tabular text-[18px] font-[800] text-white">{stat.value}</p>
                <p className="stat-label">{stat.label}</p>
              </div>
            ))}
          </div>

          {upload.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={upload.thumbnail}
              alt=""
              className="mt-4 aspect-video w-full rounded-xl border border-white/10 object-cover"
            />
          )}
        </motion.div>

        <NextStepCard
          color={ACCENTS.violet}
          icon={<LayoutDashboard size={19} />}
          title={`Pipeline yakunlandi 🎉`}
          desc="Yangi video uchun qaytadan boshlashingiz mumkin"
          cta={t.done}
          href="/dashboard"
          delay={0.2}
        />
      </motion.div>
    );
  }

  // ── Missing video ──
  if (!video && !file) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
        <StepHeader kicker={`${t.step10} · ${t.studio}`} step="10" color={RED} title={t.studioTitle} desc={t.studioDesc} />

        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="card">
          <div className="flex flex-col items-center gap-4 py-8 text-center">
            <span
              className="icon-chip"
              style={{ backgroundColor: `${RED}1a`, color: RED, border: `1px solid ${RED}33`, width: 56, height: 56 }}
            >
              <TriangleAlert size={24} />
            </span>
            <div>
              <p className="text-[15px] font-semibold text-white">{t.noVideo}</p>
              <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                Video studiyada ovoz va kadrlardan yakuniy video yig'iladi.
              </p>
            </div>
            <Link href="/dashboard/video" className="btn btn-primary btn-sm">
              <Sparkles size={14} /> {t.goVideo}
            </Link>
          </div>
        </motion.div>

        {/* Local file escape hatch */}
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }} className="card">
          <p className="section-eyebrow">{t.pickLocal}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={onPickFile}
            className="hidden"
            aria-label={t.pickLocal}
          />
          <button type="button" onClick={() => fileInputRef.current?.click()} className="btn btn-secondary mt-3 w-full sm:w-auto">
            <FileVideo size={15} /> {t.pickLocal}
          </button>
        </motion.div>
      </motion.div>
    );
  }

  // ── Setup ──
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <StepHeader
        kicker={`${t.step10} · ${t.studio}`}
        step="10"
        color={RED}
        title={t.studioTitle}
        desc={t.studioDesc}
        actions={
          scriptMatchesVideo ? (
            <button type="button" onClick={fillFromScript} className="btn btn-secondary btn-sm">
              <Wand2 size={14} /> {t.fillFromScript}
            </button>
          ) : undefined
        }
      />

      {scriptMatchesVideo && <div className="flex flex-wrap items-center gap-3"><button type="button" disabled={metadataBusy} onClick={() => void improveMetadata()} className="btn btn-secondary btn-sm">{metadataBusy ? 'AI tayyorlamoqda…' : 'Experiential AI bilan yaxshilash'}</button><span className="text-xs text-gray-400">Ixtiyoriy, pullik bo‘lishi mumkin. Avval studiyada Experiential ni yoqing.</span></div>}
      {/* Selected video card */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.06 }}
        className="card card-gradient-border"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="section-eyebrow mb-0">{t.videoTitle}</p>
          <span className="badge badge-neutral text-[11px]">{sourceName}</span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          {(file ? fileUrl : video?.videoUrl) ? (
            <video
              controls
              preload="metadata"
              src={file ? fileUrl! : videoFileUrl(video?.videoUrl)}
              className="aspect-video w-full max-w-[260px] rounded-xl border border-white/10 bg-black object-contain"
              style={{ colorScheme: 'dark' }}
            />
          ) : (
            <span
              className="icon-chip"
              style={{ backgroundColor: `${RED}1a`, color: RED, border: `1px solid ${RED}33`, width: 64, height: 64 }}
            >
              <FileVideo size={28} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-white">
              {file ? file.name : scriptMatchesVideo ? script?.title : 'Yig‘ilgan video'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
              {file ? formatSize(file.size) : video ? `${formatSize(video.size)} · ${video.resolution} · ${Math.round(video.duration / 60)} min` : ''}
            </p>
            <p className="mt-2 text-[12px] text-[var(--text-secondary)]">{t.selected}</p>
          </div>
        </div>

        {/* Swap to a local file */}
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          onChange={onPickFile}
          className="hidden"
          aria-label={t.pickLocal}
        />
        <button type="button" onClick={() => fileInputRef.current?.click()} className="btn btn-ghost btn-sm mt-3">
          <RefreshCw size={13} /> {t.pickLocal}
        </button>
      </motion.div>

      <p className="text-sm text-gray-300">{scriptMatchesVideo ? "Sarlavha, tavsif va taglar ushbu videoga bog‘langan ssenariy matnidan avtomatik tuzildi; videoning o‘zi AI bilan tahlil qilinmadi." : file ? "Sarlavha va taglar faqat fayl nomidan tuzildi. Tavsifni o‘zingiz yozing; video mazmuni tahlil qilinmadi." : "Video mazmuni aniqlanmagan; ma’lumotlarni o‘zingiz kiriting."} Tahrirlangan maydonlar avtomatik almashtirilmaydi.</p>
      {!scriptMatchesVideo && <p className="text-sm text-amber-200">Tanlangan video va joriy ssenariy o‘zaro tasdiqlanmagan. Yuklashdan oldin sarlavha, tavsif va videoni tekshiring.</p>}
      {/* Metadata */}
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="card">
        <p className="section-eyebrow">{t.metaTitle}</p>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{t.metaDesc}</p>

        <div className="mt-4 space-y-5">
          {/* Title */}
          <div>
            <label htmlFor="upload-title" className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <Type size={14} style={{ color: RED }} /> {t.titleLabel}
            </label>
            <input
              id="upload-title"
              value={title}
              onChange={(e) => { touched.current.title = true; setTitle(e.target.value.slice(0, MAX_TITLE)); }}
              placeholder={t.titlePlaceholder}
              maxLength={MAX_TITLE}
              className="input mt-2 w-full"
            />
            <p className="mt-1 text-right font-mono text-[10px] text-[var(--text-muted)]">
              {title.length}/{MAX_TITLE} {t.titleCount}
            </p>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="upload-desc" className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <AlignLeft size={14} style={{ color: RED }} /> {t.descLabel}
            </label>
            <textarea
              id="upload-desc"
              value={description}
              onChange={(e) => { touched.current.description = true; setDescription(e.target.value.slice(0, MAX_DESC)); }}
              placeholder={t.descPlaceholder}
              rows={5}
              maxLength={MAX_DESC}
              className="input mt-2 w-full resize-y"
            />
            <p className="mt-1 text-right font-mono text-[10px] text-[var(--text-muted)]">
              {description.length}/{MAX_DESC} {t.descCount}
            </p>
          </div>

          {/* Tags */}
          <div>
            <label htmlFor="upload-tag" className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <Tag size={14} style={{ color: RED }} /> {t.tagsLabel}
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium"
                  style={{ backgroundColor: `${RED}14`, color: RED, border: `1px solid ${RED}2e` }}
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => { touched.current.tags = true; setTags((prev) => prev.filter((x) => x !== tag)); }}
                    aria-label={`${tag} o'chirish`}
                    className="opacity-60 transition-opacity hover:opacity-100"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
              <input
                id="upload-tag"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag();
                  }
                  if (e.key === 'Backspace' && !tagDraft && tags.length > 0) {
                    touched.current.tags = true;
                    setTags((prev) => prev.slice(0, -1));
                  }
                }}
                onBlur={addTag}
                placeholder={tags.length === 0 ? t.tagsPlaceholder : ''}
                className="min-w-[120px] flex-1 bg-transparent px-1.5 py-1 text-[13px] text-white outline-none placeholder:text-[var(--text-muted)]"
              />
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">{t.tagsHint}</p>
          </div>

          {/* Privacy */}
          <div>
            <p className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <Globe size={14} style={{ color: RED }} /> {t.privacy}
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {PRIVACY_OPTIONS.map((option) => {
                const active = privacy === option.value;
                const Icon = option.icon;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setPrivacy(option.value)}
                    aria-pressed={active}
                    className="rounded-xl border p-3 text-left transition-all"
                    style={
                      active
                        ? { borderColor: `${RED}55`, background: `${RED}0f` }
                        : { borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Icon size={15} style={{ color: active ? RED : 'var(--text-secondary)' }} />
                      <span className="text-[13px] font-semibold text-white">{option.label}</span>
                      {active && <Check size={14} className="ml-auto" style={{ color: RED }} />}
                    </span>
                    <span className="mt-1 block text-[11px] leading-snug text-[var(--text-muted)]">{option.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Error banner */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl border border-red-500/25 bg-red-500/[0.07] px-4 py-3 text-[13px] text-red-300"
          role="alert"
        >
          {error}
        </motion.div>
      )}

      {/* Generate */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.18 }}
        className="card flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center"
      >
        <div>
          <p className="section-eyebrow mb-0">{t.estimate}</p>
          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
            {file ? formatSize(file.size) : video ? formatSize(video.size) : '—'} · {t.estimateValue}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReviewOpen(true)}
          disabled={!canUpload}
          className="btn btn-primary min-h-[48px] w-full sm:w-auto"
        >
          <UploadCloud size={17} /> {t.uploadBtn}
        </button>
      </motion.div>

      {/* Mijoz videoni ko'rib, ruxsat bermaguncha YouTube'ga hech narsa ketmaydi */}
      <UploadReviewModal
        open={reviewOpen}
        accent={RED}
        onCancel={() => setReviewOpen(false)}
        onConfirm={runUpload}
        data={{
          videoSrc: file ? fileUrl : video ? videoFileUrl(video.videoUrl) : null,
          thumbnailSrc: thumbnail?.imageUrl ? imageFileUrl(thumbnail.imageUrl) : null,
          title: effectiveTitle,
          description: description.trim(),
          tags,
          privacyLabel:
            PRIVACY_OPTIONS.find((p) => p.value === privacy)?.label ?? privacy,
          durationText: video?.duration ? `${Math.round(video.duration)} soniya` : undefined,
          sizeText: file ? formatSize(file.size) : video ? formatSize(video.size) : undefined,
        }}
      />
    </motion.div>
  );
}
