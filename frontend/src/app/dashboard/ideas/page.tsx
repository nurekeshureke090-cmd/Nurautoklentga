'use client';



import { useState, useCallback } from 'react';

import { videoIdeasApi, aiApi } from '@/lib/api';

import { getCompetitorResearch, type YouTubeProvider, type MarketVideoPreview } from '@/lib/youtube/marketing-mcp';

import MarketVideoGrid from '@/components/analytics/MarketVideoGrid';

import IdeasLoader from '@/components/animations/IdeasLoader';

import type { VideoIdea, VideoIdeasResponse } from '@/types';

import { motion } from 'framer-motion';

import toast from 'react-hot-toast';

import { ArrowRight, ArrowLeft } from 'lucide-react';

import StepHeader from '@/components/dashboard/StepHeader';

import { ACCENTS } from '@/components/dashboard/accents';

import { usePipeline } from '@/context/PipelineContext';

import { researchMatchesNiche, researchNicheId } from '@/lib/research-niche';

import { uz } from '@/lib/translations';



const t = uz.ideas;



const niches = [

  { id: 'horror', name: uz.research.nicheNames.horror, icon: '👻' },

  { id: 'horror_espanol', name: uz.research.nicheNames.horror_espanol, icon: '💀' },

  { id: 'alien_dance', name: uz.research.nicheNames.alien_dance, icon: '👽' },

  { id: 'war_stories', name: uz.research.nicheNames.war_stories, icon: '⚔️' },

  { id: 'vault_verse', name: '2D Animation', icon: '📜' },

  { id: 'entire_history', name: uz.research.nicheNames.entire_history, icon: '🌍' },

  { id: 'roblox', name: uz.research.nicheNames.roblox, icon: '🎮' },

];



const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.06 } } };

const fadeUp = {

  hidden: { opacity: 0, y: 14 },

  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },

};



export default function IdeasPage() {

  const [ideas, setIdeas] = useState<VideoIdeasResponse | null>(null);

  const [selected, setSelected] = useState<VideoIdea | null>(null);

  const [step, setStep] = useState<'select' | 'generating' | 'result'>('select');

  const [error, setError] = useState('');

  const [generatingPhase, setGeneratingPhase] = useState('');

  const [provider,setProvider]=useState<YouTubeProvider>('free');

  const [preview,setPreview]=useState<MarketVideoPreview[]>([]);

  const { research: pipelineResearch, analysis: pipelineAnalysis, setResearch: setPipelineResearch, setAnalysis: setPipelineAnalysis, setIdeas: setPipelineIdeas, selectIdea: setPipelineIdea } = usePipeline();



  const handleGenerate = useCallback(async (nicheId: string) => {

    const reuse = researchMatchesNiche(pipelineResearch, nicheId);

    if (!window.confirm(reuse ? 'Avvalgi tadqiqot AI xizmatiga tahlil va g‘oya uchun yuboriladi; kvota yoki xarajat bo‘lishi mumkin. Davom etilsinmi?' : (provider === 'shared' ? 'Saytning umumiy YouTube API kvotasi sarflanadi. ' : provider === 'composio' ? 'Composio so‘rovlar va natijalarni qayta ishlaydi. ' : 'Google hisobingiz kvotasi ishlatiladi. ') + 'MCP 30 kunlik YouTube namunasini qidiradi (12 tagacha qidiruv, 1200+ kvota birligi). Ochiq ma’lumotlar tahlil va g‘oya uchun AI xizmatiga yuboriladi; xarajat bo‘lishi mumkin. Davom etilsinmi?')) return;

    setStep('generating');

    setError('');

    setPreview([]);

    try {

      let research = researchMatchesNiche(pipelineResearch, nicheId) ? pipelineResearch : null;

      let analysis = research ? pipelineAnalysis?.analysis ?? null : null;



      if (!research) {

        setGeneratingPhase('research');

        const market = await getCompetitorResearch(nicheId, 30, undefined, provider, update=>setPreview(previous=>Array.from(new Map([...previous,...update.videos].map(v=>[v.videoId,v])).values()).slice(0,50)));

        research = market.research;

        setPreview(research.videos ?? []);

        setPipelineResearch(research);

      } else {

        setGeneratingPhase('research');

        await new Promise(r => setTimeout(r, 500));

      }



      if (!analysis) {

        setGeneratingPhase('ai');

        const aiResult = await aiApi.analyze(research);

        analysis = aiResult.analysis;

        setPipelineAnalysis(aiResult);

      } else {

        setGeneratingPhase('ai');

        await new Promise(r => setTimeout(r, 500));

      }



      setGeneratingPhase('ideas');

      const ideasResult = await videoIdeasApi.generate(research, analysis);

      setIdeas(ideasResult);

      setPipelineIdeas(ideasResult);

      setStep('result');

      toast.success(`${ideasResult.ideas.length} ta g'oya yaratildi!`);

    } catch (e) {

      const msg = e instanceof Error ? e.message : uz.errors.ideasFailed;

      setError(msg);

      setStep('select');

      toast.error(msg);

    }

  }, [pipelineResearch, pipelineAnalysis, setPipelineResearch, setPipelineAnalysis, setPipelineIdeas, provider]);



  const selectIdea = (idea: VideoIdea) => {

    setSelected(idea);

    setPipelineIdea(idea);

    toast.success(`Tanlandi: ${idea.title.slice(0, 40)}...`);

  };



  if (step === 'generating') return (

    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-2xl mx-auto text-center space-y-8">

      <div>

        <h2 className="section-title text-[20px]">{t.generating}</h2>

        <p className="section-desc mx-auto max-w-md">

          {generatingPhase === 'research' && t.genResearch}

          {generatingPhase === 'ai' && t.genAI}

          {generatingPhase === 'ideas' && t.genIdeas}

        </p>

      </div>

      <IdeasLoader />

      {preview.length>0 && <MarketVideoGrid videos={preview} searching={generatingPhase==='research'}/>}

      <div className="flex items-center justify-center gap-2 flex-wrap">

        <span className={`badge ${generatingPhase === 'research' || generatingPhase === 'ai' || generatingPhase === 'ideas' ? 'badge-success' : 'badge-neutral'}`}>

          {generatingPhase === 'research' ? '⏳ Tadqiqot' : '✓ Tadqiqot'}

        </span>

        <span className="text-[var(--text-muted)]">→</span>

        <span className={`badge ${generatingPhase === 'ai' ? 'badge-purple animate-pulse' : generatingPhase !== 'research' ? 'badge-success' : 'badge-neutral'}`}>

          {generatingPhase === 'ai' ? '⏳ AI' : generatingPhase !== 'research' ? '✓ AI' : 'AI Tahlil'}

        </span>

        <span className="text-[var(--text-muted)]">→</span>

        <span className={`badge ${generatingPhase === 'ideas' ? 'badge-warning animate-pulse' : 'badge-neutral'}`}>

          {generatingPhase === 'ideas' ? '⏳ G\'oyalar' : 'G\'oyalar'}

        </span>

      </div>

    </motion.div>

  );



  if (step === 'select') return (

    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">

      <StepHeader

        kicker="4-QADAM"

        step="04"

        color={ACCENTS.amber}

        title={t.generateTitle}

        desc={t.selectDesc}

      />



      {pipelineResearch && pipelineAnalysis && (

        <div className="card border-emerald-500/[0.12] bg-emerald-500/[0.03] flex items-center gap-4">

          <span className="text-lg">✅</span>

          <div className="flex-1">

            <p className="text-[13px] font-medium text-white">{t.researchReady}</p>

            <p className="text-[11px] text-[var(--text-tertiary)]">

              {uz.research.nicheNames[researchNicheId(pipelineResearch.niche) as keyof typeof uz.research.nicheNames] ?? pipelineResearch.niche} · {pipelineResearch.videoCount} video

            </p>

          </div>

          <span className="badge badge-success text-[10px]">{t.cached3}</span>

        </div>

      )}



      <label className="block max-w-xs text-xs text-gray-300">YouTube qidiruv manbasi<select className="field-input mt-1 block" value={provider} onChange={e=>setProvider(e.target.value as YouTubeProvider)}><option value="free">Bepul, limitsiz (YouTube.js)</option><option value="shared">Saytning umumiy YouTube API’si</option><option value="google">Google (mavjud ulanish)</option><option value="composio">Composio (sinov)</option></select></label>

      <p className="text-[11px] text-[var(--text-tertiary)]">Server AI xizmatiga ulana olmasa, video nomlari va tahlilning qisqacha qismi Pollinations’ga brauzeringizdan yuboriladi. Google tokeni yuborilmaydi.</p>

      {error && <div className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">{error}</div>}

      <motion.div variants={stagger} initial="hidden" animate="visible" className="grid grid-cols-1 sm:grid-cols-2 gap-4">

        {(pipelineResearch?.source === 'channel' ? [{ id: 'my_channel', name: 'Kanalimdagi nisha', icon: '▶' }, ...niches] : niches).map((n) => (

          <motion.button key={n.id} type="button" variants={fadeUp} whileHover={{ x: 4 }} whileTap={{ scale: 0.98 }} className="pipeline-step text-left" onClick={() => handleGenerate(n.id)}>

            <div className="pipeline-step-icon bg-amber-500/[0.08] border border-amber-500/[0.10] text-xl">{n.icon}</div>

            <div className="flex-1">

              <h3 className="text-[14px] font-semibold text-white">{n.name}</h3>

              <p className="text-[12px] text-[var(--text-tertiary)]">

                {researchMatchesNiche(pipelineResearch, n.id) ? t.cached3 : t.fullPipeline}

              </p>

            </div>

            <ArrowRight size={16} className="text-[var(--text-muted)] shrink-0" />

          </motion.button>

        ))}

      </motion.div>

    </motion.div>

  );



  if (!ideas) return null;



  return (

    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl space-y-6">

      <StepHeader

        kicker={`4-QADAM · ${t.generated}`}

        step="04"

        color={ACCENTS.amber}

        title={t.generateTitle}

        desc={`${ideas.ideas.length} ${t.ideas} · ${ideas.topIdeas.length} ta eng yaxshi`}

        actions={

          <button onClick={() => { setIdeas(null); setStep('select'); setSelected(null); }} className="btn btn-ghost btn-sm">

            <ArrowLeft size={14} /> Yangi

          </button>

        }

      />



      {ideas.topIdeas.length > 0 && (

        <div>

          <p className="section-eyebrow mb-4">🏆 {t.topPicks}</p>

          <div className="space-y-4">

            {ideas.topIdeas.map((idea) => (

              <motion.div

                key={idea.id}

                whileHover={{ y: -2 }}

                className={`card cursor-pointer transition-all ${selected?.id === idea.id ? 'border-amber-500/25 ring-1 ring-amber-500/10 bg-amber-500/[0.03]' : ''}`}

                onClick={() => selectIdea(idea)}

              >

                <div className="flex flex-col min-[480px]:flex-row items-start gap-4">

                  <div className="flex-1 min-w-0">

                    <div className="flex items-center gap-2 mb-2 flex-wrap">

                      <span className="badge badge-success text-[10px]">Ball {idea.score}</span>

                      <span className={`badge text-[10px] ${idea.competition === 'Low' ? 'badge-success' : idea.competition === 'Medium' ? 'badge-warning' : 'badge-danger'}`}>

                        {idea.competition === 'Low' ? 'Past' : idea.competition === 'Medium' ? "O'rta" : 'Yuqori'}

                      </span>

                      <span className="badge badge-neutral text-[10px]">{idea.difficulty === 'Easy' ? 'Oson' : idea.difficulty === 'Medium' ? "O'rta" : 'Qiyin'}</span>

                      {idea.topicLifecycle && (

                        <span className={`badge text-[10px] ${idea.topicLifecycle === 'Hype' ? 'badge-warning' : 'badge-purple'}`}>

                          {idea.topicLifecycle === 'Hype' ? '🔥 Hype (2–4 oy)' : '🌲 Evergreen'}

                        </span>

                      )}

                      {idea.monetizationRisk && (

                        <span className={`badge text-[10px] ${idea.monetizationRisk === 'Low' ? 'badge-success' : idea.monetizationRisk === 'Medium' ? 'badge-warning' : 'badge-danger'}`}>

                          Monetizatsiya xavfi: {idea.monetizationRisk === 'Low' ? 'Past' : idea.monetizationRisk === 'Medium' ? "O'rta" : 'Yuqori'}

                        </span>

                      )}

                    </div>

                    <h4 className="break-words text-[15px] font-semibold text-white mb-1.5">{idea.title}</h4>

                    <p className="break-words text-[13px] text-[var(--text-tertiary)] line-clamp-2">{idea.summary}</p>



                    {(idea.direction || idea.niche || idea.subniche) && (

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">

                        {idea.direction && <span className="rounded-md bg-white/[0.04] border border-white/[0.06] px-2 py-0.5">{idea.direction}</span>}

                        {idea.direction && (idea.niche || idea.subniche) && <span className="text-[var(--text-muted)]">→</span>}

                        {idea.niche && <span className="rounded-md bg-white/[0.04] border border-white/[0.06] px-2 py-0.5">{idea.niche}</span>}

                        {idea.niche && idea.subniche && <span className="text-[var(--text-muted)]">→</span>}

                        {idea.subniche && <span className="rounded-md bg-purple-500/[0.08] border border-purple-500/[0.18] px-2 py-0.5 text-purple-200 font-medium">🎯 {idea.subniche}</span>}

                      </div>

                    )}



                    <div className="mt-3 p-3 rounded-xl bg-amber-500/[0.04] border border-amber-500/[0.08]">

                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-amber-400/80 mb-1">🎣 {t.hook}</p>

                      <p className="break-words text-[13px] text-[var(--text-secondary)] leading-[1.5]">{idea.hook}</p>

                    </div>



                    {(idea.riskNote || idea.rpmEstimateNote || (idea.crossNicheTwists?.length ?? 0) > 0 || (idea.validationChecklist?.length ?? 0) > 0) && (

                      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">

                        {idea.rpmEstimateNote && (

                          <div className="rounded-lg bg-emerald-500/[0.04] border border-emerald-500/[0.10] p-2.5 text-[var(--text-secondary)]">

                            <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-emerald-300/90 mb-0.5">💰 RPM / Daromad</p>

                            <p className="break-words">{idea.rpmEstimateNote}</p>

                          </div>

                        )}

                        {idea.riskNote && (

                          <div className="rounded-lg bg-red-500/[0.04] border border-red-500/[0.10] p-2.5 text-[var(--text-secondary)]">

                            <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-red-300/90 mb-0.5">⚠️ Xavf / Eslatma</p>

                            <p className="break-words">{idea.riskNote}</p>

                          </div>

                        )}

                        {(idea.validationChecklist?.length ?? 0) > 0 && (

                          <div className="rounded-lg bg-white/[0.03] border border-white/[0.07] p-2.5 text-[var(--text-secondary)]">

                            <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-sky-300/90 mb-1">✅ Tekshiruv (Go/No-Go)</p>

                            <ul className="list-disc list-inside space-y-0.5">

                              {idea.validationChecklist!.map((item, idx) => <li key={idx} className="break-words">{item}</li>)}

                            </ul>

                          </div>

                        )}

                        {(idea.crossNicheTwists?.length ?? 0) > 0 && (

                          <div className="rounded-lg bg-white/[0.03] border border-white/[0.07] p-2.5 text-[var(--text-secondary)]">

                            <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-amber-300/90 mb-1">🔁 Mexanika burilishlari</p>

                            <ul className="list-disc list-inside space-y-0.5">

                              {idea.crossNicheTwists!.map((item, idx) => <li key={idx} className="break-words">{item}</li>)}

                            </ul>

                          </div>

                        )}

                      </div>

                    )}



                    <div className="flex flex-wrap items-center gap-3 mt-3">

                      {Object.entries(idea.scoreBreakdown).map(([k, v]) => (

                        <div key={k} className="text-center">

                          <p className="text-[14px] font-bold text-amber-300">{v}</p>

                          <p className="text-[9px] text-[var(--text-tertiary)] capitalize leading-tight">{k.replace(/([A-Z])/g, ' $1')}</p>

                          <a
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent((idea.searchKeywords?.[0] || idea.subniche || idea.niche || idea.title).trim())}&sp=EgIIBA%3D%3D`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/20 transition-colors"
                      >
                        YouTube’da tekshirish ↗
                      </a>
                    </div>

                      ))}

                    </div>

                  </div>



                  <div className="text-left min-[480px]:text-right shrink-0 flex min-[480px]:block items-end min-[480px]:items-stretch gap-3 min-[480px]:gap-0 min-w-0">

                    <p className="text-[28px] font-[800] text-amber-300 leading-none">{idea.viralScore}</p>

                    <p className="text-[9px] text-[var(--text-tertiary)]">viral</p>

                    <p className="text-[12px] text-[var(--text-tertiary)] mt-1">{idea.estimatedCTR} CTR</p>

                    <p className="text-[12px] text-[var(--text-tertiary)]">{idea.estimatedRetention} saqlash</p>

                  </div>

                </div>

              </motion.div>

            ))}

          </div>

        </div>

      )}



      <div>

        <p className="section-eyebrow mb-4">{t.allIdeas} ({ideas.ideas.length})</p>

        <motion.div variants={stagger} initial="hidden" animate="visible" className="grid grid-cols-1 sm:grid-cols-2 gap-3">

          {ideas.ideas.map((idea) => (

            <motion.div

              key={idea.id}

              variants={fadeUp}

              whileHover={{ y: -2 }}

              className={`card cursor-pointer transition-all ${selected?.id === idea.id ? 'border-amber-500/25' : ''}`}

              onClick={() => selectIdea(idea)}

            >

              <div className="flex items-center gap-2 mb-1.5">

                <span className={`badge text-[10px] ${idea.viralScore >= 80 ? 'badge-success' : idea.viralScore >= 60 ? 'badge-warning' : 'badge-neutral'}`}>

                  {idea.viralScore}

                </span>

                <span className="text-[11px] text-[var(--text-tertiary)]">{idea.estimatedDuration}</span>

              </div>

              <h4 className="break-words text-[13px] font-medium text-white line-clamp-2">{idea.title}</h4>

              <p className="break-words text-[12px] text-[var(--text-tertiary)] mt-1 line-clamp-1">{idea.whyItWillWork}</p>

            </motion.div>

          ))}

        </motion.div>

      </div>



      {selected && (

        <motion.div

          initial={{ opacity: 0, y: 20 }}

          animate={{ opacity: 1, y: 0 }}

          className="card border-amber-500/25 sticky bottom-3 sm:bottom-4 shadow-2xl shadow-black/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#1a1a22]"

        >

          <div className="min-w-0">

            <p className="text-[10px] text-[var(--text-tertiary)]">{t.selected}</p>

            <p className="text-[14px] font-medium text-white truncate">{selected.title}</p>

          </div>

          <div className="grid grid-cols-2 gap-2 w-full sm:w-auto shrink-0">

            <a href="/dashboard/script" className="btn btn-secondary btn-sm">📝 {uz.script.scriptGen.split(' ')[0]}</a>

            <a href="/dashboard/thumbnail" className="btn btn-primary btn-sm">🖼️ {uz.thumbnail.thumbDesigner.split(' ')[0]}</a>

          </div>

        </motion.div>

      )}

    </motion.div>

  );

}

