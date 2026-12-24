'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { thumbnailApi, researchApi, aiApi } from '@/lib/api';
import ThumbnailLoader from '@/components/animations/ThumbnailLoader';
import type { Thumbnail, VideoIdea } from '@/types';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Copy,
  Check,
  AudioLines,
  Zap,
  ExternalLink,
  Download,
  Upload,
  Loader2,
  Eye,
  EyeOff,
  X,
  Wand2,
} from 'lucide-react';
import StepHeader from '@/components/dashboard/StepHeader';
import NextStepCard from '@/components/dashboard/NextStepCard';
import FlowExtensionCard from '@/components/dashboard/FlowExtensionCard';
import { ACCENTS } from '@/components/dashboard/accents';
import { usePipeline } from '@/context/PipelineContext';
import {
  runFlow,
  pingExtension,
  extensionVersion,
  type FlowProgress,
} from '@/lib/flow-extension';
import { uz } from '@/lib/translations';

const t = uz.thumbnail;
const FLOW_URL = 'https://flow.google.com/';

type ExtStatus = 'checking' | 'ready' | 'missing';

export default function ThumbnailPage() {
  const {
    selectedIdea,
    research: pipelineResearch,
    analysis: pipelineAnalysis,
    thumbnail: pipelineThumbnail,
    setThumbnail: setPipelineThumbnail,
  } = usePipeline();

  const [thumb, setThumb] = useState<Thumbnail | null>(pipelineThumbnail);
  const [idea, setIdea] = useState<VideoIdea | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  // Flow & AI image states
  const [extStatus, setExtStatus] = useState<ExtStatus>('checking');
  const [extVersion, setExtVersion] = useState<string | null>(null);
  const [flowGenerating, setFlowGenerating] = useState(false);
  const [directGenerating, setDirectGenerating] = useState(false);
  const [flowProgress, setFlowProgress] = useState<FlowProgress | null>(null);
  const [customPrompt, setCustomPrompt] = useState('');
  const [showOverlay, setShowOverlay] = useState(false);

  const cancelFlowRef = useRef<(() => void) | null>(null);
  const cancelConceptRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const checkExtension = useCallback(async () => {
    setExtStatus('checking');
    const alive = await pingExtension();
    setExtStatus(alive ? 'ready' : 'missing');
    setExtVersion(extensionVersion());
  }, []);

  useEffect(() => {
    checkExtension();
  }, [checkExtension]);

  useEffect(() => {
    if (selectedIdea) {
      setIdea(selectedIdea);
    } else if (typeof window !== 'undefined') {
      const s = sessionStorage.getItem('nurauto_selected_idea');
      if (s) try { setIdea(JSON.parse(s)); } catch {}
    }
  }, [selectedIdea]);

  useEffect(() => {
    if (thumb?.prompt) {
      setCustomPrompt(thumb.prompt);
    }
  }, [thumb?.prompt]);

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        return true;
      } catch {
        return false;
      }
    }
  };

  const handleGenerate = useCallback(async () => {
    if (!idea) { setError(t.noIdea); return; }
    setLoading(true);
    setError('');
    const controller = new AbortController();
    cancelConceptRef.current = controller;
    try {
      let research = pipelineResearch;
      let analysis = pipelineAnalysis?.analysis;

      if (!research) {
        toast.loading('Tadqiqot ma\'lumotlari olinmoqda...', { id: 'thumb-research' });
        research = await researchApi.analyzeNiche(idea.contentGapUsed || 'horror', controller.signal);
        toast.success('Tadqiqot tayyor', { id: 'thumb-research' });
      }

      if (controller.signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      if (!analysis) {
        toast.loading('AI tahlil bajarilmoqda...', { id: 'thumb-ai' });
        analysis = (await aiApi.analyze(research, controller.signal)).analysis;
        toast.success('Tahlil tayyor', { id: 'thumb-ai' });
      }

      if (controller.signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      toast.loading('Miniatyura konseptsiyasi yaratilmoqda...', { id: 'thumb-gen' });
      const result = await thumbnailApi.generate(idea, research, analysis, controller.signal);
      if (controller.signal.aborted) return;
      setThumb(result.thumbnail);
      setCustomPrompt(result.thumbnail.prompt);
      setPipelineThumbnail(result.thumbnail);
      toast.success('Miniatyura konseptsiyasi va Flow prompti tayyor!', { id: 'thumb-gen' });
    } catch (e) {
      const msg = e instanceof DOMException && e.name === 'AbortError' ? 'Miniatyura yaratish to‘xtatildi.' : e instanceof Error ? e.message : uz.errors.thumbFailed;
      setError(msg);
      toast.error(msg, { id: 'thumb-gen' });
    } finally {
      cancelConceptRef.current = null;
      toast.dismiss('thumb-research'); toast.dismiss('thumb-ai');
      setLoading(false);
    }
  }, [idea, pipelineResearch, pipelineAnalysis, setPipelineThumbnail]);

  /**
   * Shu sahifaning o'zida 16:9 rasm yaratish (kengaytmasiz / mobil Chrome uchun)
   */
  const handleDirectImageGenerate = useCallback(async () => {
    if (!thumb) return;
    const activePrompt = (customPrompt || thumb.prompt).trim();
    if (!activePrompt) {
      toast.error('Prompt bo\'sh bo\'lmasligi kerak');
      return;
    }

    setError('');
    setDirectGenerating(true);
    toast.loading('16:9 miniatyura rasmi yaratilmoqda...', { id: 'thumb-direct' });

    try {
      const res = await fetch('/api/image-gen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: activePrompt }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.data?.imageUrl) {
        throw new Error(json?.message || 'Rasm yaratishda xatolik');
      }

      const updated: Thumbnail = {
        ...thumb,
        prompt: activePrompt,
        imageUrl: json.data.imageUrl,
      };
      setThumb(updated);
      setPipelineThumbnail(updated);
      toast.success('Miniatyura rasmi tayyor!', { id: 'thumb-direct' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Rasm yaratishda xatolik';
      setError(msg);
      toast.error(msg, { id: 'thumb-direct' });
    } finally {
      setDirectGenerating(false);
    }
  }, [thumb, customPrompt, setPipelineThumbnail]);

  /**
   * Google Flow (flow.google.com) orqali rasm generatsiya qilish:
   * 1) Agar Chrome'da NurAuto Flow Bridge v1.1.0 kengaytmasi ulangan bo'lsa —
   *    avtomatik flow.google.com'ni ochadi, "+ Новый проект" tugmasini o'zi bosadi,
   *    promptni yozib Generate qiladi va rasmni shu sahifaga qaytaradi.
   * 2) Agar kengaytma o'rnatilmagan bo'lsa (masalan, oddiy Android Chrome'da) —
   *    shu sahifaning o'zida avtomatik 16:9 rasm yaratadi (va promptni buferga nusxalaydi).
   */
  const handleFlowGenerate = useCallback(async () => {
    if (!thumb) return;
    const activePrompt = (customPrompt || thumb.prompt).trim();
    if (!activePrompt) {
      toast.error('Flow uchun prompt bo\'sh bo\'lmasligi kerak');
      return;
    }

    setError('');
    const alive = await pingExtension(1500);

    if (!alive) {
      setExtStatus('missing');
      await copyTextToClipboard(activePrompt);
      // Kengaytma yo'q bo'lsa (masalan Android Chrome'da), shu sahifaning o'zida rasm yaratamiz!
      await handleDirectImageGenerate();
      return;
    }

    setExtStatus('ready');
    setFlowGenerating(true);
    setFlowProgress({
      phase: 'preparing',
      current: 0,
      total: 1,
      batchSize: 1,
      message: 'flow.google.com da "+ Новый проект" ochilmoqda va prompt yuborilmoqda...',
    });
    toast.loading('Google Flow (+ Новый проект) orqali rasm yaratilmoqda...', { id: 'thumb-flow' });

    try {
      let generatedDataUrl: string | null = null;

      const { promise, cancel } = runFlow(
        [{ id: 'thumbnail-1', prompt: activePrompt, mode: 'image' }],
        {
          onProgress: (p) => {
            setFlowProgress(p);
            if (p.message) {
              toast.loading(p.message, { id: 'thumb-flow' });
            }
          },
          onMedia: (m) => {
            const dataUri = m.base64.startsWith('data:')
              ? m.base64
              : `data:${m.mimeType || 'image/png'};base64,${m.base64}`;
            generatedDataUrl = dataUri;
            // Preserve the actual result immediately even if the bridge later disconnects.
            const updated: Thumbnail = { ...thumb, prompt: activePrompt, imageUrl: dataUri };
            setThumb(updated);
            setPipelineThumbnail(updated);
          },
        }
      );

      cancelFlowRef.current = cancel;
      const result = await promise;
      cancelFlowRef.current = null;

      if (!generatedDataUrl && result.media[0]) {
        const m = result.media[0];
        generatedDataUrl = m.base64.startsWith('data:')
          ? m.base64
          : `data:${m.mimeType || 'image/png'};base64,${m.base64}`;
      }

      if (!generatedDataUrl) {
        const firstErr = result.errors[0]?.error;
        throw new Error(
          firstErr
            ? `Flow xatosi: ${firstErr}`
            : 'Rasm olinmadi — flow.google.com oynasida Google hisobingizga kirganingizni tekshiring'
        );
      }

      const updated: Thumbnail = {
        ...thumb,
        prompt: activePrompt,
        imageUrl: generatedDataUrl,
      };
      setThumb(updated);
      setPipelineThumbnail(updated);
      toast.success('Miniatyura rasmi Google Flow orqali yaratildi!', { id: 'thumb-flow' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Flow orqali rasm yaratishda xatolik';
      setError(msg);
      toast.error(msg, { id: 'thumb-flow' });
    } finally {
      cancelFlowRef.current = null;
      setFlowGenerating(false);
      setFlowProgress(null);
    }
  }, [thumb, customPrompt, setPipelineThumbnail, handleDirectImageGenerate]);

  const handleOpenFlowDirect = async () => {
    if (!thumb) return;
    const activePrompt = (customPrompt || thumb.prompt).trim();
    await copyTextToClipboard(activePrompt);
    window.open(FLOW_URL, '_blank', 'noopener,noreferrer');
    toast.success(
      'Prompt nusxalandi! flow.google.com da "+ Новый проект" bosib, promptni joylang (Paste).',
      { duration: 5000 }
    );
  };

  const handleUploadFromDevice = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !thumb) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const updated: Thumbnail = {
          ...thumb,
          imageUrl: reader.result,
        };
        setThumb(updated);
        setPipelineThumbnail(updated);
        setError('');
        toast.success('Miniatyura rasmi yuklandi!');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDownloadThumbnail = async () => {
    if (!thumb) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (thumb.imageUrl) {
        await new Promise<void>((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            ctx.drawImage(img, 0, 0, 1280, 720);
            resolve();
          };
          img.onerror = () => reject(new Error('Rasmni yuklab bo\'lmadi'));
          img.src = thumb.imageUrl!;
        });
      } else {
        const grad = ctx.createLinearGradient(0, 0, 1280, 720);
        grad.addColorStop(0, thumb.colors.primary);
        grad.addColorStop(1, thumb.colors.secondary);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1280, 720);
      }

      if (showOverlay && thumb.textOverlay.primary) {
        const darkGrad = ctx.createLinearGradient(0, 420, 0, 720);
        darkGrad.addColorStop(0, 'rgba(0,0,0,0.15)');
        darkGrad.addColorStop(1, 'rgba(0,0,0,0.78)');
        ctx.fillStyle = darkGrad;
        ctx.fillRect(0, 0, 1280, 720);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 18;
        ctx.font = '900 68px sans-serif';
        ctx.fillText(thumb.textOverlay.primary, 640, 360, 1160);

        if (thumb.textOverlay.secondary) {
          ctx.fillStyle = thumb.colors.accent || '#22d3ee';
          ctx.font = '800 38px sans-serif';
          ctx.fillText(thumb.textOverlay.secondary, 640, 430, 1120);
        }
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `nurauto-thumbnail-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Miniatyura (.png) yuklab olindi!');
    } catch {
      toast.error('Yuklab olishda xatolik yuz berdi');
    }
  };

  const copyPrompt = async () => {
    if (!thumb) return;
    const ok = await copyTextToClipboard(customPrompt || thumb.prompt);
    if (!ok) {
      toast.error('Nusxalashda xatolik');
      return;
    }
    setCopiedPrompt(true);
    toast.success('Flow prompt nusxalandi!');
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const copyTextOverlay = async () => {
    if (!thumb) return;
    const text = `${thumb.textOverlay.primary}\n${thumb.textOverlay.secondary}`;
    const ok = await copyTextToClipboard(text);
    if (!ok) {
      toast.error('Nusxalashda xatolik');
      return;
    }
    setCopiedText(true);
    toast.success('Matn nusxalandi!');
    setTimeout(() => setCopiedText(false), 2000);
  };

  if (loading) return <div><ThumbnailLoader /><div className="mt-4 text-center"><button type="button" className="btn btn-secondary" onClick={() => cancelConceptRef.current?.abort()}>To‘xtatish</button><p className="mt-2 text-xs text-gray-400">To‘xtatish brauzerdagi kutishni yakunlaydi; yuborilgan so‘rov xizmatda davom etishi mumkin.</p></div></div>;

  if (!thumb) return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <StepHeader
        kicker={t.step6}
        step="06"
        color={ACCENTS.pink}
        title={t.thumbDesigner}
        desc={t.selectDesc}
      />
      {error && <div className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">{error}</div>}
      {idea ? (
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="card">
          <p className="section-eyebrow mb-3">{t.selectedIdea}</p>
          <h4 className="break-words text-[15px] font-semibold text-white mb-3">{idea.title}</h4>
          {idea.thumbnailConcept && (
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] mb-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)] mb-1">Miniatyura konseptsiyasi</p>
              <p className="text-[13px] text-[var(--text-secondary)] leading-[1.6]">{idea.thumbnailConcept}</p>
            </div>
          )}
          {idea.thumbnailText && (
            <div className="p-4 rounded-xl bg-pink-500/[0.04] border border-pink-500/[0.08] mb-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-pink-400/80 mb-1">Tavsiya etilgan matn</p>
              <p className="text-[16px] text-white font-bold">{idea.thumbnailText}</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2 mb-6">
            <span className={`badge text-[10px] ${pipelineResearch ? 'badge-success' : 'badge-neutral'}`}>
              {pipelineResearch ? '✓ Tadqiqot' : `○ ${uz.script.researchWillFetch}`}
            </span>
            <span className={`badge text-[10px] ${pipelineAnalysis ? 'badge-success' : 'badge-neutral'}`}>
              {pipelineAnalysis ? '✓ Tahlil' : `○ ${uz.script.analysisWillFetch}`}
            </span>
          </div>

          <motion.button onClick={handleGenerate} whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }} className="btn btn-primary w-full min-h-[48px]">
            🖼️ {t.generateThumb}
          </motion.button>
        </motion.div>
      ) : (
        <div className="card text-center py-16">
          <div className="text-4xl mb-4">🖼️</div>
          <p className="text-[14px] text-[var(--text-secondary)] mb-4">{t.noIdea}</p>
          <a href="/dashboard/ideas" className="btn btn-primary">💡 {t.goIdeas}</a>
        </div>
      )}
    </motion.div>
  );

  const isBusy = flowGenerating || directGenerating;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl space-y-6">
      <StepHeader
        kicker={`${t.step6} · ${t.thumbConcept}`}
        step="06"
        color={ACCENTS.pink}
        title={idea?.title ?? 'Miniatyura'}
        actions={
          <button
            onClick={() => {
              setThumb(null);
              setPipelineThumbnail(null as unknown as Thumbnail);
            }}
            className="btn btn-ghost btn-sm"
          >
            ← Yangi
          </button>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">
          {error}
        </div>
      )}

      {/* Flow Bridge Status Card */}
      <FlowExtensionCard
        status={extStatus}
        version={extVersion}
        onRecheck={checkExtension}
        accent={ACCENTS.pink}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="space-y-3"
        >
          <div className="card p-0 overflow-hidden">
            <div
              className="aspect-video relative flex items-center justify-center overflow-hidden"
              style={{
                background: `linear-gradient(135deg, ${thumb.colors.primary}, ${thumb.colors.secondary})`,
              }}
            >
              {thumb.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumb.imageUrl}
                  alt={idea?.title ?? 'Miniatyura'}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}

              <div className={`absolute inset-0 ${thumb.imageUrl ? 'bg-black/35' : 'bg-black/20'}`} />

              {showOverlay && (
                <div className="relative z-10 text-center p-6">
                  <p className="text-2xl sm:text-4xl font-black text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] leading-tight">
                    {thumb.textOverlay.primary}
                  </p>
                  {thumb.textOverlay.secondary && (
                    <p
                      className="text-base sm:text-xl font-bold mt-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
                      style={{ color: thumb.colors.accent || '#22d3ee' }}
                    >
                      {thumb.textOverlay.secondary}
                    </p>
                  )}
                </div>
              )}

              <div
                className="absolute bottom-0 left-0 right-0 h-1.5"
                style={{ background: thumb.colors.accent }}
              />

              {/* Status badge on corner */}
              <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
                <span className={`badge text-[10px] ${thumb.imageUrl ? 'badge-success' : 'badge-warning'}`}>
                  {thumb.imageUrl ? '✓ Rasm tayyor (16:9)' : '⚡ Rasm hali yaratilmagan'}
                </span>
              </div>
            </div>
          </div>

          {/* Image Generation Action Bar */}
          <div className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12px] font-semibold text-white">
                Miniatyura rasmini yaratish
              </p>
              <button
                type="button"
                onClick={() => setShowOverlay((v) => !v)}
                className="btn btn-ghost btn-sm text-[11px]"
              >
                {showOverlay ? <><EyeOff size={13} /> Matnni yashirish</> : <><Eye size={13} /> Matnni ko&apos;rsatish</>}
              </button>
            </div>

            {flowGenerating && flowProgress && (
              <div className="rounded-xl border border-pink-500/20 bg-pink-500/[0.06] p-3 text-[12px] text-pink-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Loader2 size={15} className="animate-spin shrink-0 text-pink-400" />
                  <span className="truncate">{flowProgress.message || 'flow.google.com da rasm yaratilmoqda...'}</span>
                </div>
                {cancelFlowRef.current && (
                  <button
                    type="button"
                    onClick={() => cancelFlowRef.current?.()}
                    className="btn btn-ghost btn-sm text-red-300 shrink-0"
                  >
                    <X size={13} /> Bekor qilish
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <motion.button
                type="button"
                onClick={handleFlowGenerate}
                disabled={isBusy}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className="btn btn-primary w-full min-h-[44px]"
              >
                {isBusy ? (
                  <><Loader2 size={15} className="animate-spin" /> Rasm yaratilmoqda...</>
                ) : extStatus === 'ready' ? (
                  <><Zap size={15} /> Flow&apos;da avtomatik yaratish</>
                ) : (
                  <><Wand2 size={15} /> Shu yerda rasm yaratish (AI)</>
                )}
              </motion.button>

              <motion.button
                type="button"
                onClick={handleOpenFlowDirect}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className="btn btn-secondary w-full min-h-[44px]"
              >
                <ExternalLink size={15} /> flow.google.com (Prompt nusxalanadi)
              </motion.button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadFromDevice}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn btn-ghost btn-sm w-full justify-center border border-white/[0.06]"
              >
                <Upload size={14} /> Flow&apos;dan saqlangan rasmni yuklash
              </button>

              <button
                type="button"
                onClick={handleDownloadThumbnail}
                className="btn btn-ghost btn-sm w-full justify-center border border-white/[0.06]"
              >
                <Download size={14} /> Miniatyurani yuklab olish (.png)
              </button>
            </div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 }} className="space-y-4">
          <div className="card">
            <p className="section-eyebrow mb-2">{t.concept}</p>
            <p className="text-[14px] text-[var(--text-secondary)] leading-[1.7]">{thumb.concept}</p>
          </div>

          <div className="card">
            <p className="section-eyebrow mb-3">{t.colorPalette}</p>
            <div className="grid grid-cols-4 gap-3">
              {[
                { color: thumb.colors.primary, label: t.primary },
                { color: thumb.colors.secondary, label: t.secondary },
                { color: thumb.colors.accent, label: t.accent },
                { color: thumb.colors.highlight, label: t.highlight },
              ].map(({ color, label }) => (
                <div key={label} className="text-center">
                  <div
                    className="w-full aspect-square rounded-xl border border-white/[0.08] mb-1.5"
                    style={{ backgroundColor: color }}
                  />
                  <p className="text-[10px] text-[var(--text-muted)]">{label}</p>
                  <p className="text-[10px] font-mono text-[var(--text-tertiary)]">{color}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <p className="section-eyebrow mb-3">{t.composition}</p>
            <div className="space-y-2">
              {[
                { label: t.rule, value: thumb.composition.rule },
                { label: t.subject, value: thumb.composition.subjectPosition },
                { label: t.textPosition, value: thumb.composition.textPosition },
                { label: t.depthLayers, value: thumb.composition.depthLayers },
                { label: t.mood, value: thumb.mood },
                { label: t.style, value: thumb.style },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between text-[13px]">
                  <span className="text-[var(--text-muted)]">{label}</span>
                  <span className="text-[var(--text-secondary)] font-medium">{value}</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Editable Flow Prompt Card */}
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="section-eyebrow mb-0">{t.aiPrompt} (Google Flow uchun)</p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Promptni tahrirlab, shu yerda rasm yarating yoki Flow Bridge kengaytmasi orqali flow.google.com&apos;ga yuboring
            </p>
          </div>
          <div className="flex items-center gap-2">
            <motion.button onClick={copyPrompt} whileTap={{ scale: 0.95 }} className="btn btn-ghost btn-sm">
              {copiedPrompt ? <><Check size={14} /> {uz.common.copied}</> : <><Copy size={14} /> {uz.common.copy}</>}
            </motion.button>
            <motion.button onClick={handleFlowGenerate} disabled={isBusy} whileTap={{ scale: 0.95 }} className="btn btn-primary btn-sm">
              <Zap size={14} /> Rasm yaratish
            </motion.button>
          </div>
        </div>
        <textarea
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          rows={3}
          className="w-full rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 text-[13px] text-[var(--text-secondary)] leading-[1.6] focus:border-pink-500/40 focus:outline-none"
        />
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="card">
        <p className="section-eyebrow mb-3">{t.visualElements}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: t.background, value: thumb.visualElements.background },
            { label: t.foreground, value: thumb.visualElements.foreground },
            { label: t.focus, value: thumb.visualElements.focus },
          ].map(({ label, value }) => (
            <div key={label} className="p-3 rounded-xl bg-white/[0.02]">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)] mb-1">{label}</p>
              <p className="text-[13px] text-[var(--text-secondary)] leading-[1.5]">{value}</p>
            </div>
          ))}
        </div>
        {thumb.visualElements.hiddenDetails.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/[0.05]">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)] mb-2">{t.hiddenDetails}</p>
            <div className="flex flex-wrap gap-2">
              {thumb.visualElements.hiddenDetails.map((d, i) => (
                <span key={i} className="px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.05] text-[12px] text-[var(--text-tertiary)]">
                  {d}
                </span>
              ))}
            </div>
          </div>
        )}
      </motion.div>

      {thumb.textOverlay.primary && (
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card">
          <div className="flex items-center justify-between mb-3">
            <p className="section-eyebrow mb-0">{t.textOverlay}</p>
            <motion.button onClick={copyTextOverlay} whileTap={{ scale: 0.95 }} className="btn btn-ghost btn-sm">
              {copiedText ? <><Check size={14} /> {uz.common.copied}</> : <><Copy size={14} /> {uz.common.copy}</>}
            </motion.button>
          </div>
          <div className="space-y-2">
            <p className="text-[18px] font-black text-white">{thumb.textOverlay.primary}</p>
            {thumb.textOverlay.secondary && (
              <p className="text-[14px] font-bold text-[var(--text-secondary)]">{thumb.textOverlay.secondary}</p>
            )}
          </div>
        </motion.div>
      )}

      <NextStepCard
        color={ACCENTS.cyan}
        icon={<AudioLines size={19} />}
        title={`${t.thumbComplete} 🖼️`}
        desc={t.nextStepDesc}
        cta={t.audioStudio}
        href="/dashboard/audio"
        delay={0.35}
      />
    </motion.div>
  );
}
