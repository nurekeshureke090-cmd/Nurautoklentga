'use client';

import { useState, useCallback } from 'react';
import { aiApi, researchApi } from '@/lib/api';
import ExperientialSettings from '@/components/ai/ExperientialSettings';
import { readGateway } from '@/lib/experiential';
import AnalysisLoader from '@/components/animations/AnalysisLoader';
import type { AIAnalysisResponse, Niche } from '@/types';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowRight, RefreshCw, Lightbulb } from 'lucide-react';
import StepHeader from '@/components/dashboard/StepHeader';
import NextStepCard from '@/components/dashboard/NextStepCard';
import { ACCENTS } from '@/components/dashboard/accents';
import { usePipeline } from '@/context/PipelineContext';
import { researchMatchesNiche, researchNicheId } from '@/lib/research-niche';
import { uz } from '@/lib/translations';

const t = uz.analysis;

const niches: Niche[] = [
  { id: 'horror', name: 'Horror Stories', language: 'en' },
  { id: 'horror_espanol', name: 'Horror Español', language: 'es' },
  { id: 'war_stories', name: 'War Stories', language: 'en' },
  { id: 'history', name: 'Uncover History', language: 'en' },
];

const nicheIcons: Record<string, string> = {
  my_channel: '▶',
  horror: '👻',
  horror_espanol: '💀',
  war_stories: '⚔️',
  history: '🏛️',
};

const nicheNamesUz: Record<string, string> = {
  my_channel: 'Kanalimdagi nisha',
  horror: uz.research.nicheNames.horror,
  horror_espanol: uz.research.nicheNames.horror_espanol,
  war_stories: uz.research.nicheNames.war_stories,
  history: uz.research.nicheNames.history,
};

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.06 } } };
const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
};

export default function AnalysisPage() {
  const [analysis, setAnalysis] = useState<AIAnalysisResponse | null>(null);
  const [step, setStep] = useState<'select' | 'processing' | 'result'>('select');
  const [progress, setProgress] = useState<'research' | 'ai'>('research');
  const [error, setError] = useState('');
  const [selectedNiche, setSelectedNiche] = useState('');
  const [activeProvider, setActiveProvider] = useState('Tanlangan AI');
  const { research: pipelineResearch, setResearch: setPipelineResearch, setAnalysis: setPipelineAnalysis } = usePipeline();

  const handleStart = useCallback(async (nicheId: string) => {
    setSelectedNiche(nicheId);
    setError('');
    setStep('processing');
    setProgress('research');
    try {
      let research = researchMatchesNiche(pipelineResearch, nicheId) ? pipelineResearch : null;
      if (!research) {
        research = await researchApi.analyzeNiche(nicheId);
        setPipelineResearch(research);
      }
      const gateway = readGateway();
      setActiveProvider(gateway.enabled ? `Experiential · ${gateway.model}` : 'Standart AI');
      setProgress('ai');
      const result = await aiApi.analyze(research);
      setAnalysis(result);
      setPipelineAnalysis(result);
      setStep('result');
      toast.success('AI tahlil tugadi!');
    } catch (e) {
      const msg = e instanceof Error ? e.message : uz.errors.analysisFailed;
      setError(msg);
      setStep('select');
      toast.error(msg);
    }
  }, [pipelineResearch, setPipelineResearch, setPipelineAnalysis]);

  if (step === 'processing') {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-2xl mx-auto space-y-8 text-center">
        <div>
          <h2 className="section-title text-[20px]">
            {progress === 'research' ? t.researchingNiche : t.aiProgress}
          </h2>
          <p className="section-desc mx-auto max-w-md">
            {progress === 'research'
              ? `${t.collectData} ${nicheNamesUz[selectedNiche] ?? selectedNiche}`
              : `${activeProvider} ma’lumotlarni tahlil qilmoqda`}
          </p>
        </div>
        <AnalysisLoader />
        <div className="flex items-center justify-center gap-2">
          <span className={`badge ${progress === 'research' ? 'badge-info animate-pulse' : 'badge-success'}`}>
            {progress === 'research' ? '⏳ Tadqiqot' : '✓ Tadqiqot'}
          </span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2"><path d="m9 18 6-6-6-6" /></svg>
          <span className={`badge ${progress === 'ai' ? 'badge-purple animate-pulse' : 'badge-neutral'}`}>
            {progress === 'ai' ? '⏳ AI Tahlil' : 'AI Tahlil'}
          </span>
        </div>
      </motion.div>
    );
  }

  if (step === 'select') {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
        <StepHeader
          kicker={t.step3}
          step="03"
          color={ACCENTS.violet}
          title={t.aiMarket}
          desc={t.selectDesc}
        />

        <ExperientialSettings/>

        {pipelineResearch && (
          <div className="card border-emerald-500/[0.12] bg-emerald-500/[0.03] flex items-center gap-4">
            <span className="text-lg">📊</span>
            <div className="flex-1">
              <p className="text-[13px] font-medium text-white">Oldingi tadqiqot mavjud: <span className="text-emerald-300 capitalize">{nicheNamesUz[researchNicheId(pipelineResearch.niche)] ?? pipelineResearch.niche}</span></p>
              <p className="text-[11px] text-[var(--text-tertiary)]">{pipelineResearch.videoCount} video tahlil qilindi</p>
            </div>
            <span className="badge badge-success text-[10px]">{t.cached2}</span>
          </div>
        )}

        {error && <div className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">{error}</div>}
        <motion.div variants={stagger} initial="hidden" animate="visible" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(pipelineResearch?.source === 'channel' ? [{ id: 'my_channel', name: 'Kanalimdagi nisha', language: 'auto' }, ...niches] : niches).map((n) => (
            <motion.button key={n.id} type="button" variants={fadeUp} whileHover={{ x: 4 }} whileTap={{ scale: 0.98 }} className="pipeline-step text-left" onClick={() => handleStart(n.id)}>
              <div className="pipeline-step-icon bg-violet-500/[0.08] border border-violet-500/[0.10]">
                {nicheIcons[n.id] ?? '🧠'}
              </div>
              <div className="flex-1">
                <h3 className="text-[14px] font-semibold text-white">{nicheNamesUz[n.id] ?? n.name}</h3>
                <p className="text-[12px] text-[var(--text-tertiary)]">
                  {researchMatchesNiche(pipelineResearch, n.id) ? t.researchCached : 'Tadqiqot + AI Tahlil'}
                </p>
              </div>
              <ArrowRight size={16} className="text-[var(--text-muted)] shrink-0" />
            </motion.button>
          ))}
        </motion.div>
      </motion.div>
    );
  }

  if (!analysis) return null;
  const a = analysis.analysis;
  const m = analysis.metrics;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl space-y-6">
      <StepHeader
        kicker="AI TAHLIL"
        step="03"
        color={ACCENTS.violet}
        title={<span className="capitalize">{nicheNamesUz[selectedNiche] ?? selectedNiche}</span>}
        actions={
          <>
            <span className="badge badge-purple">{Math.round(a.confidence * 100)}% {t.confidence}</span>
            <span className="badge badge-info hidden sm:inline-flex">{m.model}</span>
            <button onClick={() => { setAnalysis(null); setStep('select'); }} className="btn btn-ghost btn-sm">
              <RefreshCw size={14} /> {t.reAnalyze}
            </button>
          </>
        }
      />

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card">          <p className="section-eyebrow mb-2">{t.marketSummary}</p>
        <p className="break-words text-[14px] text-[var(--text-secondary)] leading-[1.7]">{a.marketSummary}</p>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 }} className="card">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-400/80 mb-3">✅ {t.successfulPatterns}</p>
          <ul className="space-y-2.5">
            {a.successfulPatterns.map((p, i) => (
              <li key={i} className="text-[13px] text-[var(--text-secondary)] flex items-start gap-2.5 leading-[1.5]">
                <span className="text-emerald-400/60 mt-0.5 shrink-0">•</span>{p}
              </li>
            ))}
          </ul>
        </motion.div>
        <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 }} className="card">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-red-400/80 mb-3">❌ {t.avoidPatterns}</p>
          <ul className="space-y-2.5">
            {a.avoidPatterns.map((p, i) => (
              <li key={i} className="text-[13px] text-[var(--text-secondary)] flex items-start gap-2.5 leading-[1.5]">
                <span className="text-red-400/60 mt-0.5 shrink-0">•</span>{p}
              </li>
            ))}
          </ul>
        </motion.div>
      </div>

      {a.contentGaps.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card">
          <p className="section-eyebrow mb-3">{t.contentGaps}</p>
          <div className="flex flex-wrap gap-2">
            {a.contentGaps.map((gap, i) => (
              <span key={i} className="px-3 py-1.5 rounded-lg bg-amber-500/[0.06] border border-amber-500/[0.10] text-[12px] font-medium text-amber-300">
                💡 {gap}
              </span>
            ))}
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="card break-words">
          <p className="section-eyebrow mb-2">🎯 {t.recommendedDirection}</p>
          <p className="break-words text-[14px] text-[var(--text-secondary)] leading-[1.7]">{a.recommendedDirection}</p>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="card break-words">
          <p className="section-eyebrow mb-2">👥 {t.audienceProfile}</p>
          <p className="break-words text-[14px] text-[var(--text-secondary)] leading-[1.7]">{a.audienceProfile}</p>
        </motion.div>
      </div>

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card grid grid-cols-1 min-[480px]:grid-cols-3 gap-4 text-center overflow-hidden">
        <div>
          <p className="text-[22px] font-[800] text-violet-300">{(m.responseTime / 1000).toFixed(1)}s</p>
          <p className="stat-label">{t.responseTime}</p>
        </div>
        <div>
          <p className="text-[22px] font-[800] text-violet-300">{m.totalTokens.toLocaleString()}</p>
          <p className="stat-label">{t.tokens}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[22px] font-[800] text-violet-300 truncate">{m.model}</p>
          <p className="stat-label">{t.model}</p>
        </div>
      </motion.div>

      <NextStepCard
        color={ACCENTS.amber}
        icon={<Lightbulb size={19} />}
        title="Tahlil tugadi 🧠"
        desc={t.nextStepDesc}
        cta={t.generateIdeas}
        href="/dashboard/ideas"
        delay={0.35}
      />
    </motion.div>
  );
}
