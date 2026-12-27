'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { aiApi, videoIdeasApi } from '@/lib/api';
import { streamCompetitorResearch, type YouTubeProvider, type CompetitorAnalysis, type MarketVideoPreview } from '@/lib/youtube/marketing-mcp';
import MarketVideoGrid from './MarketVideoGrid';
import type { AIAnalysisResponse, VideoIdea, VideoIdeasResponse } from '@/types';
import { defaultGeminiVoiceId } from '@/lib/gemini-tts';
import { defaultFlowStyleForNiche } from '@/lib/flow-extension';
import { studioWorkFromMarket, saveStudioWork } from '@/lib/unified-studio';

const niches = [{ id:'vault_verse', name:'2D Animation · Illustrated Documentary' },{ id:'entire_history', name:'To\u2018liq tarix (hujjatli film)' },{ id:'war_stories', name:'Urush hikoyalari' },{ id:'horror', name:'Qo\u2018rqinchli hikoyalar' },{ id:'horror_espanol', name:'Ispancha qo\u2018rqinchli hikoyalar' },{ id:'roblox', name:'Roblox (o\u2018yin videolari)' },{ id:'alien_dance', name:'Alien Dance (bolalar uchun raqs)' }];
type Duration = 'any' | 'medium' | 'long';
type PartialResult = { provider:YouTubeProvider; niche:string; days:number; duration:Duration; market:CompetitorAnalysis; analysis?:AIAnalysisResponse; idea?:VideoIdea; ideaOptions?:VideoIdeasResponse };

export default function McpMarketAnalysis() {
  const router=useRouter();
  const [niche,setNiche]=useState('vault_verse');
  const [days,setDays]=useState(30);
  const [duration,setDuration]=useState<Duration>('medium');
  const [data,setData]=useState<PartialResult|null>(null);
  const [provider]=useState<YouTubeProvider>('free');
  const [previewVideos,setPreviewVideos]=useState<MarketVideoPreview[]>([]);
  const [searching,setSearching]=useState(false);
  const [busy,setBusy]=useState(false);
  const [stage,setStage]=useState('');
  const [error,setError]=useState('');
  const [ideaError,setIdeaError]=useState('');
  const active=useRef(false);

  const generateIdea = async (current: PartialResult) => {
    if (!current.analysis) return;
    setIdeaError('');
    setStage('G\u2018oya tayyorlanmoqda...');
    try {
      const ideas = await videoIdeasApi.generate(current.market.research, current.analysis.analysis);
      const idea = ideas.topIdeas?.[0] || ideas.ideas?.[0];
      if (idea) {
        setData({...current, idea, ideaOptions: ideas});
        setStage('Tayyor.');
      } else {
        setIdeaError('AI g\u2018oya qaytarmadi. Qayta urinib ko\u2018ring.');
      }
    } catch (e) {
      setIdeaError(e instanceof Error ? e.message : 'G\u2018oya yaratilmadi.');
    }
  };

  const run=async()=>{
    if (active.current) return;
    active.current=true; setBusy(true); setError(''); setIdeaError(''); setData(null); setPreviewVideos([]);
    try {
      setStage('Videolar qidirilmoqda...');
      setSearching(true);
      const market=await streamCompetitorResearch(niche, days, update => {
        setPreviewVideos(prev => {
          const map = new Map(prev.map(v => [v.videoId, v]));
          for (const v of update.videos) map.set(v.videoId, v);
          return Array.from(map.values()).slice(0, 80);
        });
        setStage(`Topilmoqda: ${update.completed}/${update.total}`);
      }, undefined, duration, provider);
      setSearching(false);
      let current: PartialResult = {provider, niche, days, duration, market};
      setData(current);

      setStage('Trendlar tahlil qilinmoqda...');
      const analysis = await aiApi.analyze(market.research);
      current = {...current, analysis};
      setData(current);

      await generateIdea(current);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Xato yuz berdi.');
    } finally {
      active.current=false; setBusy(false); setSearching(false);
    }
  };

  const transfer=async()=>{
    if (!data?.idea || !data.market) return;
    setBusy(true);
    try {
      const voice={language:'en' as const, voice:defaultGeminiVoiceId(data.niche), rate:0, pitch:0, volume:0};
      const evidence = {
        days: data.days,
        publishedAfter: data.market.publishedAfter,
        publishedBefore: data.market.publishedBefore,
        channelCount: data.market.channels.length,
        averageChannelViews: data.market.averageChannelViews,
      };
      const work=studioWorkFromMarket(crypto.randomUUID(), voice, defaultFlowStyleForNiche(data.niche), data.niche, data.market.research, data.analysis, data.idea, evidence, data.ideaOptions);
      await saveStudioWork(work);
      router.push(`/dashboard/studio?work=${encodeURIComponent(work.id)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Saqlab bo\u2018lmadi.');
    } finally { setBusy(false); }
  };

  return <section className="card space-y-4">
    <div><p className="text-xs font-bold text-yellow-400">NISHA TAHLILI</p><h2 className="mt-1 text-lg font-bold text-white">Konkurent videolari va g\u2018oya</h2></div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-xs text-gray-300">Nisha<select className="field-input mt-1 block" value={niche} disabled={busy} onChange={e=>{setNiche(e.target.value);setData(null);setPreviewVideos([]);}}>{niches.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></label>
      <div className="text-xs text-gray-300"><span className="block">Davr</span><div className="mt-2 flex gap-2">{[7,14,30,90].map(d=><button key={d} type="button" disabled={busy} onClick={()=>{setDays(d);setData(null);setPreviewVideos([]);}} className={`rounded-lg border px-3 py-2 text-sm ${days===d?'border-yellow-400 bg-yellow-400/15 text-yellow-200':'border-white/15 text-gray-300'}`}>{d} kun</button>)}</div></div>
      <label className="text-xs text-gray-300">Turi<select className="field-input mt-1 block" value={duration} disabled={busy} onChange={e=>setDuration(e.target.value as Duration)}><option value="medium">4–20 daqiqa</option><option value="long">20+ daqiqa</option><option value="any">Har qanday</option></select></label>
    </div>
    <button type="button" disabled={busy} onClick={()=>void run()} className="rounded-lg bg-yellow-400 px-5 py-2.5 text-sm font-bold text-black">{busy ? 'Ishlayapti...' : 'Tahlilni boshlash'}</button>
    {error && <p className="text-sm text-red-400">{error}</p>}
    {stage && <p className="text-sm text-yellow-300">{stage}</p>}
    <MarketVideoGrid videos={previewVideos} searching={searching}/>
    {data?.analysis && <div className="rounded-lg border border-white/10 p-4"><h3 className="font-bold text-white">Trendlar</h3><p className="mt-2 text-sm text-gray-300">{data.analysis.analysis.trendSummary || data.analysis.analysis.marketSummary}</p>{data.analysis.analysis.trendingTopics && <ul className="mt-2 list-disc pl-5 text-sm text-gray-300">{data.analysis.analysis.trendingTopics.map((t,i)=><li key={i}>{t}</li>)}</ul>}</div>}
    {ideaError && <div className="rounded-lg border border-red-400/30 bg-red-400/5 p-4"><p className="text-sm text-red-300">{ideaError}</p><button type="button" onClick={()=>data && void generateIdea(data)} disabled={busy} className="mt-2 text-sm text-yellow-300 underline">Qayta urinish</button></div>}
    {data?.idea && <div className="rounded-lg border border-yellow-400/30 bg-yellow-400/5 p-4"><h3 className="font-bold text-yellow-200">G\u2018oya</h3><p className="mt-2 text-lg font-semibold text-white">{data.idea.title}</p><p className="mt-1 text-sm text-gray-300">{data.idea.summary}</p><button type="button" onClick={()=>void transfer()} disabled={busy} className="mt-4 rounded-lg bg-yellow-400 px-5 py-2 text-sm font-bold text-black">Studio\u2018ga o\u2018tkazish</button></div>}
  </section>;
}
