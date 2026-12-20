'use client';

import { useState, useEffect, useCallback } from 'react';
import { aiApi, researchApi } from '@/lib/api';
import { getChannelResearch } from '@/lib/youtube/channel-research';
import { streamCompetitorResearch } from '@/lib/youtube/marketing-mcp';
import ResearchLoader from '@/components/animations/ResearchLoader';
import NicheInsights from '@/components/research/NicheInsights';
import type { AIAnalysis, Niche, ResearchResult } from '@/types';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowRight, ArrowLeft, Video, Eye, ThumbsUp, Tags, Brain } from 'lucide-react';
import StepHeader from '@/components/dashboard/StepHeader';
import StatTile from '@/components/dashboard/StatTile';
import NextStepCard from '@/components/dashboard/NextStepCard';
import { ACCENTS } from '@/components/dashboard/accents';
import { usePipeline } from '@/context/PipelineContext';
import { researchNicheId } from '@/lib/research-niche';
import { uz } from '@/lib/translations';

const t = uz.research;

const nicheMeta: Record<string, { icon: string; color: string; gradient: string; border: string }> = {
  horror: { icon: '👻', color: 'text-violet-300', gradient: 'from-violet-500/20 to-purple-600/20', border: 'border-violet-500/10' },
  horror_espanol: { icon: '💀', color: 'text-red-300', gradient: 'from-red-500/20 to-rose-600/20', border: 'border-red-500/10' },
  alien_dance: { icon: '👽', color: 'text-lime-300', gradient: 'from-lime-500/20 to-fuchsia-600/20', border: 'border-lime-500/10' },
  war_stories: { icon: '⚔️', color: 'text-amber-300', gradient: 'from-amber-500/20 to-orange-600/20', border: 'border-amber-500/10' },
  vault_verse: { icon: '📜', color: 'text-amber-300', gradient: 'from-amber-500/20 to-yellow-600/20', border: 'border-amber-500/10' },
  entire_history: { icon: '🌍', color: 'text-sky-300', gradient: 'from-sky-500/20 to-blue-600/20', border: 'border-sky-500/10' },
  roblox: { icon: '🎮', color: 'text-lime-300', gradient: 'from-lime-500/20 to-green-600/20', border: 'border-lime-500/10' },
  history: { icon: '🏛️', color: 'text-emerald-300', gradient: 'from-emerald-500/20 to-green-600/20', border: 'border-emerald-500/10' },
};

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.06 } } };
const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
};

export default function ResearchPage() {
  const [niches, setNiches] = useState<Niche[]>([]);
  const [result, setResult] = useState<ResearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [channelAnalysis, setChannelAnalysis] = useState<AIAnalysis | null>(null);
  const [channelAiError, setChannelAiError] = useState('');
  const [analyzingChannel, setAnalyzingChannel] = useState(false);
  const { youtubeChannel, setResearch, setAnalysis } = usePipeline();

  useEffect(() => {
    researchApi.getNiches().then(setNiches).catch((e) => { setError(e.message); toast.error(e.message); }).finally(() => setLoading(false));
  }, []);

  const handleAnalyze = useCallback(async (niche: string) => {
    setAnalyzing(true);
    setError('');
    try {
      // The 2D documentary niche must use the approved three-channel reference set.
      // The legacy Data API keyword search was failing before the pipeline could advance.
      const data = niche === 'vault_verse'
        ? {
            ...(await streamCompetitorResearch(niche, 365, () => undefined, undefined, 'any', 'free')).research,
            niche: '2D Animation',
          }
        : await researchApi.analyzeNiche(niche);
      setResult(data);
      setResearch(data);
      toast.success('Tadqiqot tugadi!');
    } catch (e) {
      const msg = e instanceof Error ? e.message : uz.errors.researchFailed;
      setError(msg);
      toast.error(msg);
    } finally {
      setAnalyzing(false);
    }
  }, [setResearch]);

  const handleChannelResearch = useCallback(async () => {
    setAnalyzing(true);
    setAnalyzingChannel(true);
    setError('');
    setChannelAnalysis(null);
    setChannelAiError('');
    try {
      const data = await getChannelResearch();
      setResearch(data);
      // Show the real channel statistics even when the optional AI service is unavailable.
      try {
        const ai = await aiApi.analyze(data);
        setChannelAnalysis(ai.analysis);
        setAnalysis(ai);
      } catch (e) {
        setChannelAiError(e instanceof Error ? e.message : 'AI xulosasini olish imkoni bo‘lmadi.');
      }
      setResult(data);
      toast.success('Kanal videolari tahlil qilindi');
    } catch (e) {
      const message = e instanceof Error ? e.message : uz.errors.researchFailed;
      setError(message);
      toast.error(message);
    } finally {
      setAnalyzing(false);
      setAnalyzingChannel(false);
    }
  }, [setResearch, setAnalysis]);

  if (analyzing) return analyzingChannel ? (
    <div className="py-12 text-center text-cyan-300">Kanalingiz videolari va yo‘nalishi tahlil qilinmoqda…</div>
  ) : <ResearchLoader />;

  if (result) {
    const nicheId = researchNicheId(result.niche);
    const m = nicheMeta[nicheId] ?? nicheMeta.horror;
    const nicheName = t.nicheNames[nicheId as keyof typeof t.nicheNames] ?? result.niche;
    const cyan = ACCENTS.cyan;
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl space-y-6">
        <StepHeader
          kicker={t.researchComplete}
          step="02"
          color={cyan}
          title={<span className="capitalize">{nicheName}</span>}
          desc={result.source === 'channel' ? 'Kanal videolari va o‘xshash YouTube videolari asosida' : result.language ? `🌐 ${result.language.toUpperCase()}` : undefined}
          actions={
            <button onClick={() => setResult(null)} className="btn btn-ghost btn-sm">
              <ArrowLeft size={14} /> {t.newResearch}
            </button>
          }
        />

        <motion.div variants={stagger} initial="hidden" animate="visible" className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {[
            { value: result.videoCount, label: t.videosAnalyzed, icon: <Video size={19} />, color: cyan },
            { value: result.averageViews.toLocaleString(), label: t.avgViews, icon: <Eye size={19} />, color: '#a78bfa' },
            { value: result.averageLikes.toLocaleString(), label: t.avgLikes, icon: <ThumbsUp size={19} />, color: '#f472b6' },
            { value: result.keywords.length, label: t.keywords, icon: <Tags size={19} />, color: '#fbbf24' },
          ].map((s) => (
            <motion.div key={s.label} variants={fadeUp}>
              <StatTile icon={s.icon} value={s.value} label={s.label} color={s.color} />
            </motion.div>
          ))}
        </motion.div>

        {result.source === 'channel' && (
          <div className="card space-y-3">
            <p className="section-eyebrow">Kanalingiz yo‘nalishi</p>
            {channelAnalysis ? (
              <>
                <p className="text-[13px] text-[var(--text-secondary)] whitespace-pre-line">{channelAnalysis.marketSummary}</p>
                {channelAnalysis.recommendedDirection && <p className="text-[13px] text-cyan-300">{channelAnalysis.recommendedDirection}</p>}
              </>
            ) : (
              <p className="text-[13px] text-amber-300">AI xulosasi olinmadi: {channelAiError || 'keyinroq qayta urinib ko‘ring.'}</p>
            )}
            <p className="text-[11px] text-[var(--text-tertiary)]">Kanalning oxirgi videolari va YouTube qidiruvidan topilgan o‘xshash ommaviy videolar solishtirildi. Ko‘rishlar — umumiy (lifetime) hisoblagich.</p>
          </div>
        )}

        {result.source === 'channel' && (
          <div className="card space-y-4">
            <div>
              <p className="section-eyebrow">Tekshirilgan video namunasi</p>
              <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                O‘z kanalingiz: {result.channelVideos?.length ?? 0} ta · O‘xshash ommaviy videolar: {result.videos?.length ?? 0} ta · Topilgan kanallar: {result.competitors.length} ta
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-white">Kanalingizdagi oxirgi videolar</p>
              {(result.channelVideos ?? []).slice(0, 50).map((video) => (
                <a key={video.videoId} href={`https://www.youtube.com/watch?v=${video.videoId}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2 hover:bg-white/[0.06]">
                  <span className="min-w-0 truncate text-xs text-[var(--text-secondary)]">{video.title}</span>
                  <span className="shrink-0 text-[11px] text-cyan-300">{video.viewCount.toLocaleString()} views</span>
                </a>
              ))}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-white">O‘xshash kanallardan topilgan videolar</p>
              {(result.videos ?? []).slice(0, 150).map((video) => (
                <a key={video.videoId} href={`https://www.youtube.com/watch?v=${video.videoId}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2 hover:bg-white/[0.06]">
                  <span className="min-w-0 truncate text-xs text-[var(--text-secondary)]">{video.title} <span className="text-[var(--text-tertiary)]">· {video.channelTitle}</span></span>
                  <span className="shrink-0 text-[11px] text-cyan-300">{video.viewCount.toLocaleString()} views</span>
                </a>
              ))}
            </div>
            <p className="text-[11px] text-[var(--text-tertiary)]">Oxirgi 3 ta kanal videosi va eng ko‘p ko‘rilgan 5 ta o‘xshash videoning ochiq subtitrlari mavjud bo‘lsa, matni AI tahliliga qo‘shiladi. Ochiq subtitr bo‘lmagan videolar uchun sarlavha va statistikalar ishlatiladi.</p>
          </div>
        )}

        {result.insights && <NicheInsights insights={result.insights} />}

        {result.keywords.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card">
            <p className="section-eyebrow mb-3">{t.keywords}</p>
            <div className="flex flex-wrap gap-2">
              {result.keywords.map((kw, i) => (
                <span key={i} className="px-3 py-1.5 rounded-lg bg-cyan-500/[0.08] border border-cyan-500/[0.10] text-[12px] font-medium text-cyan-300">
                  {kw.keyword} <span className="text-cyan-300/50 ml-1">{kw.count}</span>
                </span>
              ))}
            </div>
          </motion.div>
        )}

        {result.titlePatterns.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="card">
            <p className="section-eyebrow mb-3">{t.titlePatterns}</p>
            <div className="space-y-2">
              {result.titlePatterns.map((tp, i) => (
                <div key={i} className="flex items-start gap-3 text-[13px] text-[var(--text-secondary)]">
                  <span className="text-cyan-400/60 mt-0.5 shrink-0">•</span>
                  <div>
                    <span>{tp.pattern}</span>
                    <span className="text-[var(--text-muted)] ml-2">({tp.count}x)</span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {result.competitors.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card">
            <p className="section-eyebrow mb-3">{t.topCompetitors}</p>
            <div className="space-y-3">
              {result.competitors.map((comp, i) => (
                <div key={i} className="flex items-center justify-between py-2 border-b border-white/[0.04] last:border-0 last:pb-0 first:pt-0">
                  <span className="text-[13px] font-medium text-white">{comp.channelName ?? comp.channelId}</span>
                  <div className="flex items-center gap-4 text-[11px] text-[var(--text-tertiary)]">
                    <span>{comp.averageViews.toLocaleString()} {t.avgViews2}</span>
                    <span>{comp.uploadFrequency}</span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        <NextStepCard
          color={ACCENTS.violet}
          icon={<Brain size={19} />}
          title="Tadqiqot tugadi 🔍"
          desc={t.nextStepDesc}
          cta={t.aiAnalysis}
          href="/dashboard/analysis"
          delay={0.35}
        />
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <StepHeader
        kicker={t.step2}
        step="02"
        color={ACCENTS.cyan}
        title={t.selectNiche}
        desc={t.selectDesc}
      />

      {error && (
        <div className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">{error}</div>
      )}

      <motion.div variants={stagger} initial="hidden" animate="visible" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <motion.button type="button" variants={fadeUp} whileHover={{ x: 4 }} whileTap={{ scale: 0.98 }} className="pipeline-step text-left border-cyan-500/25" onClick={handleChannelResearch}>
          <div className="pipeline-step-icon bg-cyan-500/[0.12] border border-cyan-500/20 text-xl">▶</div>
          <div className="flex-1 min-w-0">
            <h3 className="text-[14px] font-semibold text-white">Kanalimdagi nisha</h3>
            <p className="text-[12px] text-[var(--text-tertiary)]">{youtubeChannel?.channelName ?? 'Ulangan kanal videolari asosida'}</p>
          </div>
          <ArrowRight size={16} className="text-[var(--text-muted)] shrink-0" />
        </motion.button>
        {(loading ? Array(4).fill(null) : niches).map((niche, i) => {
          const meta = niche ? nicheMeta[niche.id] ?? nicheMeta.horror : null;
          const nicheName = niche ? (t.nicheNames[niche.id as keyof typeof t.nicheNames] ?? niche.name) : null;
          return (
            <motion.button
              key={niche?.id ?? i}
              type="button"
              disabled={!niche}
              variants={fadeUp}
              whileHover={{ x: 4 }}
              whileTap={{ scale: 0.98 }}
              className="pipeline-step text-left disabled:cursor-wait disabled:opacity-50"
              onClick={() => niche && handleAnalyze(niche.id)}
            >
              {niche && meta ? (
                <>
                  <div className={`pipeline-step-icon bg-gradient-to-br ${meta.gradient} border ${meta.border} text-xl`}>
                    {meta.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[14px] font-semibold text-white">{nicheName}</h3>
                    <p className="text-[12px] text-[var(--text-tertiary)]">Til: {niche.language.toUpperCase()}</p>
                  </div>
                  <ArrowRight size={16} className="text-[var(--text-muted)] shrink-0" />
                </>
              ) : (
                <div className="flex items-center gap-4 animate-pulse">
                  <div className="w-11 h-11 rounded-xl bg-white/[0.04]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 rounded bg-white/[0.06]" />
                    <div className="h-3 w-1/3 rounded bg-white/[0.04]" />
                  </div>
                </div>
              )}
            </motion.button>
          );
        })}
      </motion.div>
    </motion.div>
  );
}
