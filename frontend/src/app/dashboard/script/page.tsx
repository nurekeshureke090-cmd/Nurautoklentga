'use client';

import { useState, useEffect, useCallback } from 'react';
import { scriptApi, researchApi, aiApi } from '@/lib/api';
import ScriptLoader from '@/components/animations/ScriptLoader';
import type { Script, VideoIdea } from '@/types';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { Copy, Check, ChevronDown, Image } from 'lucide-react';
import StepHeader from '@/components/dashboard/StepHeader';
import NextStepCard from '@/components/dashboard/NextStepCard';
import { ACCENTS } from '@/components/dashboard/accents';
import { usePipeline } from '@/context/PipelineContext';
import { uz } from '@/lib/translations';

const t = uz.script;

const partLabels: Record<string, string> = {
  intro: t.parts.intro,
  story_1: t.parts.story_1,
  story_2: t.parts.story_2,
  story_3: t.parts.story_3,
  conclusion: t.parts.conclusion,
  outro: t.parts.outro,
};

export default function ScriptPage() {
  const [script, setScript] = useState<Script | null>(null);
  const [idea, setIdea] = useState<VideoIdea | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [durationMinutes, setDurationMinutes] = useState<number>(10);
  const {
    selectedIdea,
    script: pipelineScript,
    research: pipelineResearch,
    analysis: pipelineAnalysis,
    setScript: setPipelineScript,
  } = usePipeline();

  useEffect(() => { setScript(pipelineScript); }, [pipelineScript]);

  useEffect(() => {
    if (selectedIdea) {
      setIdea(selectedIdea);
    } else if (typeof window !== 'undefined') {
      const s = sessionStorage.getItem('nurauto_selected_idea');
      if (s) try { setIdea(JSON.parse(s)); } catch {}
    }
  }, [selectedIdea]);

  const handleGenerate = useCallback(async () => {
    if (!idea) { setError(t.selectFirst); return; }
    setLoading(true);
    setError('');
    try {
      let research = pipelineResearch;
      let analysis = pipelineAnalysis?.analysis;

      if (!research) {
        toast.loading('Tadqiqot ma\'lumotlari olinmoqda...', { id: 'script-research' });
        research = await researchApi.analyzeNiche(idea.contentGapUsed || 'horror');
        toast.success('Tadqiqot tayyor', { id: 'script-research' });
      }

      if (!analysis) {
        toast.loading('AI tahlil bajarilmoqda...', { id: 'script-ai' });
        analysis = (await aiApi.analyze(research)).analysis;
        toast.success('Tahlil tayyor', { id: 'script-ai' });
      }

      toast.loading('Ssenariy yaratilmoqda...', { id: 'script-gen' });
      const result = await scriptApi.generate(idea, research, analysis, durationMinutes);
      setScript(result.script);
      setPipelineScript(result.script);
      toast.success('Ssenariy yaratildi!', { id: 'script-gen' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : uz.errors.scriptFailed;
      setError(msg);
      toast.error(msg, { id: 'script-gen' });
    } finally {
      setLoading(false);
    }
  }, [idea, pipelineResearch, pipelineAnalysis, durationMinutes, setPipelineScript]);

  const copyScript = async () => {
    if (!script) return;
    const txt = [
      `# ${script.title}`, '',
      `Ildim: ${script.hook}`, '', '---', '',
      ...script.structure.map(p =>
        `[${p.timecode}] ${partLabels[p.type] ?? p.type}\n\n${p.content}\n\nVizual: ${p.visual}\nAudio: ${p.audio}\nTonus: ${p.tone}\n`
      ),
      '---', '',
      `Davomiylik: ${script.metadata.totalDuration}`,
      `So'zlar: ${script.metadata.wordCount}`,
      `Tonus: ${script.metadata.tone}`,
      '', 'Ishlab chiqarish maslahatlari:',
      ...script.metadata.productionTips.map(t => `• ${t}`)
    ].join('\n');
    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = txt;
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
    setCopied(true);
    toast.success('Ssenariy nusxalandi!');
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) return <ScriptLoader />;

  if (!script) return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <StepHeader
        kicker={t.step5}
        step="05"
        color={ACCENTS.emerald}
        title={t.scriptGen}
        desc={t.selectDesc}
      />
      <p className="text-[11px] text-[var(--text-tertiary)]">Bepul Pollinations qisqaroq ssenariy yaratishi mumkin; davomiylik haqiqiy matndan hisoblanadi. Server ulanmasa, g‘oya va tadqiqotning qisqacha qismi brauzeringiz orqali Pollinations’ga yuboriladi.</p>
      {error && <div className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">{error}</div>}

      {idea ? (
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="card">
          <p className="section-eyebrow mb-3">{t.selectedIdea}</p>
          <h4 className="break-words text-[15px] font-semibold text-white mb-3">{idea.title}</h4>
          <div className="break-words p-4 rounded-xl bg-amber-500/[0.04] border border-amber-500/[0.08] mb-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-amber-400/80 mb-1">🎣 {t.hook}</p>
            <p className="break-words text-[14px] text-[var(--text-secondary)] leading-[1.6]">{idea.hook}</p>
          </div>

          <div className="flex flex-wrap gap-2 mb-4">
            <span className={`badge text-[10px] ${pipelineResearch ? 'badge-success' : 'badge-neutral'}`}>
              {pipelineResearch ? '✓ Tadqiqot' : `○ ${t.researchWillFetch}`}
            </span>
            <span className={`badge text-[10px] ${pipelineAnalysis ? 'badge-success' : 'badge-neutral'}`}>
              {pipelineAnalysis ? '✓ Tahlil' : `○ ${t.analysisWillFetch}`}
            </span>
          </div>

          <div className="mb-5">
            <p className="text-[11px] font-medium text-[var(--text-secondary)] mb-2">Davomiylik (daqiqa)</p>
            <div className="flex flex-wrap gap-2">
              {[3, 5, 8, 10, 12, 15].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setDurationMinutes(min)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors ${
                    durationMinutes === min
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-white/[0.03] border-white/[0.08] text-[var(--text-tertiary)] hover:text-white'
                  }`}
                >
                  {min} daq
                </button>
              ))}
            </div>
          </div>

          <motion.button
            onClick={handleGenerate}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="btn btn-primary w-full min-h-[48px]"
          >
            📝 {t.generateScript}
          </motion.button>
        </motion.div>
      ) : (
        <div className="card text-center py-16">
          <div className="text-4xl mb-4">📝</div>
          <p className="text-[14px] text-[var(--text-secondary)] mb-4">{t.noIdea}</p>
          <a href="/dashboard/ideas" className="btn btn-primary">💡 {t.goIdeas}</a>
        </div>
      )}
    </motion.div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl space-y-6">
      <StepHeader
        kicker={`${t.step5} · SSENARIY`}
        step="05"
        color={ACCENTS.emerald}
        title={script.title}
        desc={`${script.metadata.totalDuration} · ${script.metadata.wordCount} so'z`}
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <motion.button onClick={copyScript} whileTap={{ scale: 0.95 }} className="btn btn-secondary btn-sm">
              {copied ? <><Check size={14} /> {uz.common.copied}</> : <><Copy size={14} /> {uz.common.copy}</>}
            </motion.button>
            <button onClick={() => { setScript(null); setPipelineScript(null); setIdea(null); }} className="btn btn-ghost btn-sm">← {t.newScript}</button>
          </div>
        }
      />

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card border-amber-500/[0.12] bg-amber-500/[0.03]">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-400/80 mb-2">🎣 {t.hook}</p>
        <p className="break-words text-[16px] text-[var(--text-secondary)] italic leading-[1.7]">&ldquo;{script.hook}&rdquo;</p>
      </motion.div>

      <div className="space-y-3">
        {script.structure.map((part, idx) => (
          <motion.div
            key={part.part}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + idx * 0.04 }}
            className="card cursor-pointer hover:border-emerald-500/[0.18] transition-all"
            onClick={() => setExpanded(expanded === part.part ? null : part.part)}
          >
            <div className="flex items-center gap-3">
              <span className="text-[13px] font-semibold text-white">{partLabels[part.type] ?? part.type}</span>
              <span className="text-[11px] text-[var(--text-muted)] font-mono">{part.timecode}</span>
              <ChevronDown size={14} className={`ml-auto text-[var(--text-muted)] transition-transform duration-200 ${expanded === part.part ? 'rotate-180' : ''}`} />
            </div>
            <p className={`break-words text-[14px] text-[var(--text-secondary)] leading-[1.7] mt-2 whitespace-pre-wrap ${expanded !== part.part ? 'line-clamp-3' : ''}`}>
              {part.content}
            </p>
            <AnimatePresence>
              {expanded === part.part && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] }}
                  className="overflow-hidden"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-white/[0.05]">
                    {[
                      { label: t.visual, value: part.visual },
                      { label: t.audio, value: part.audio },
                      { label: t.toneLabel, value: part.tone },
                    ].map(({ label, value }) => (
                      <div key={label} className="p-3 rounded-xl bg-white/[0.02]">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)] mb-1">{label}</p>
                        <p className="text-[13px] text-[var(--text-secondary)] leading-[1.5]">{value}</p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card">
        <p className="section-eyebrow mb-4">📊 TAFSILOTLAR</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
          {[
            { value: script.metadata.totalDuration, label: t.duration },
            { value: script.metadata.wordCount, label: t.words },
            { value: script.metadata.tone, label: t.tone },
            { value: script.metadata.difficulty === 'Easy' ? 'Oson' : script.metadata.difficulty === 'Medium' ? "O'rta" : 'Qiyin', label: t.difficulty },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-[18px] font-[800] text-white">{s.value}</p>
              <p className="stat-label">{s.label}</p>
            </div>
          ))}
        </div>
        {script.metadata.productionTips.length > 0 && (
          <div className="mt-4 pt-4 border-t border-white/[0.05]">
            <p className="text-[13px] font-semibold text-white mb-2">{t.productionTips}</p>
            {script.metadata.productionTips.map((tip, i) => (
              <p key={i} className="text-[13px] text-[var(--text-tertiary)] leading-[1.6]">• {tip}</p>
            ))}
          </div>
        )}
      </motion.div>

      <NextStepCard
        color={ACCENTS.pink}
        icon={<Image size={19} />}
        title={`${t.scriptComplete} 📝`}
        desc={t.nextStepDesc}
        cta={t.thumbnail}
        href="/dashboard/thumbnail"
        delay={0.35}
      />
    </motion.div>
  );
}
