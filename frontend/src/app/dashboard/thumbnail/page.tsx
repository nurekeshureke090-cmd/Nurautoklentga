'use client';

import { useState, useEffect, useCallback } from 'react';
import { thumbnailApi, researchApi, aiApi } from '@/lib/api';
import ThumbnailLoader from '@/components/animations/ThumbnailLoader';
import type { Thumbnail, VideoIdea } from '@/types';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Copy, Check, AudioLines } from 'lucide-react';
import StepHeader from '@/components/dashboard/StepHeader';
import NextStepCard from '@/components/dashboard/NextStepCard';
import { ACCENTS } from '@/components/dashboard/accents';
import { usePipeline } from '@/context/PipelineContext';
import { uz } from '@/lib/translations';

const t = uz.thumbnail;

export default function ThumbnailPage() {
  const [thumb, setThumb] = useState<Thumbnail | null>(null);
  const [idea, setIdea] = useState<VideoIdea | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const {
    selectedIdea,
    research: pipelineResearch,
    analysis: pipelineAnalysis,
    setThumbnail: setPipelineThumbnail,
  } = usePipeline();

  useEffect(() => {
    if (selectedIdea) {
      setIdea(selectedIdea);
    } else if (typeof window !== 'undefined') {
      const s = sessionStorage.getItem('nurauto_selected_idea');
      if (s) try { setIdea(JSON.parse(s)); } catch {}
    }
  }, [selectedIdea]);

  const handleGenerate = useCallback(async () => {
    if (!idea) { setError(t.noIdea); return; }
    setLoading(true);
    setError('');
    try {
      let research = pipelineResearch;
      let analysis = pipelineAnalysis?.analysis;

      if (!research) {
        toast.loading('Tadqiqot ma\'lumotlari olinmoqda...', { id: 'thumb-research' });
        research = await researchApi.analyzeNiche(idea.contentGapUsed || 'horror');
        toast.success('Tadqiqot tayyor', { id: 'thumb-research' });
      }

      if (!analysis) {
        toast.loading('AI tahlil bajarilmoqda...', { id: 'thumb-ai' });
        analysis = (await aiApi.analyze(research)).analysis;
        toast.success('Tahlil tayyor', { id: 'thumb-ai' });
      }

      toast.loading('Miniatyura konseptsiyasi yaratilmoqda...', { id: 'thumb-gen' });
      const result = await thumbnailApi.generate(idea, research, analysis);
      setThumb(result.thumbnail);
      setPipelineThumbnail(result.thumbnail);
      toast.success('Miniatyura konseptsiyasi yaratildi!', { id: 'thumb-gen' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : uz.errors.thumbFailed;
      setError(msg);
      toast.error(msg, { id: 'thumb-gen' });
    } finally {
      setLoading(false);
    }
  }, [idea, pipelineResearch, pipelineAnalysis, setPipelineThumbnail]);

  const copyPrompt = async () => {
    if (!thumb) return;
    try {
      await navigator.clipboard.writeText(thumb.prompt);
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = thumb.prompt;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        toast.error('Nusxalashda xatolik');
        return;
      }
    }
    setCopiedPrompt(true);
    toast.success('AI so\'rov nusxalandi!');
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const copyTextOverlay = async () => {
    if (!thumb) return;
    const text = `${thumb.textOverlay.primary}\n${thumb.textOverlay.secondary}`;
    try {
      await navigator.clipboard.writeText(text);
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
      } catch {
        toast.error('Nusxalashda xatolik');
        return;
      }
    }
    setCopiedText(true);
    toast.success('Matn nusxalandi!');
    setTimeout(() => setCopiedText(false), 2000);
  };

  if (loading) return <ThumbnailLoader />;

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

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl space-y-6">
      <StepHeader
        kicker={`${t.step6} · ${t.thumbConcept}`}
        step="06"
        color={ACCENTS.pink}
        title={idea?.title ?? 'Miniatyura'}
        actions={
          <button onClick={() => { setThumb(null); setIdea(null); }} className="btn btn-ghost btn-sm">← Yangi</button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="card p-0 overflow-hidden"
        >
          <div
            className="aspect-video relative flex items-center justify-center"
            style={{
              background: `linear-gradient(135deg, ${thumb.colors.primary}, ${thumb.colors.secondary})`,
            }}
          >
            <div className="absolute inset-0 bg-black/20" />
            <div className="relative z-10 text-center p-6">
              <p className="text-3xl sm:text-4xl font-black text-white drop-shadow-lg leading-tight">
                {thumb.textOverlay.primary}
              </p>
              {thumb.textOverlay.secondary && (
                <p className="text-lg sm:text-xl font-bold text-white/80 mt-2">
                  {thumb.textOverlay.secondary}
                </p>
              )}
            </div>
            <div
              className="absolute bottom-0 left-0 right-0 h-1.5"
              style={{ background: thumb.colors.accent }}
            />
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

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card">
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

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="card">
        <div className="flex items-center justify-between mb-3">
          <p className="section-eyebrow mb-0">{t.aiPrompt}</p>
          <motion.button onClick={copyPrompt} whileTap={{ scale: 0.95 }} className="btn btn-ghost btn-sm">
            {copiedPrompt ? <><Check size={14} /> {uz.common.copied}</> : <><Copy size={14} /> {uz.common.copy}</>}
          </motion.button>
        </div>
        <p className="text-[13px] text-[var(--text-secondary)] leading-[1.7] bg-white/[0.02] p-4 rounded-xl border border-white/[0.04]">
          {thumb.prompt}
        </p>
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
