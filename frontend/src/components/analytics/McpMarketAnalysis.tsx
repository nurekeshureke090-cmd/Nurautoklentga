'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { aiApi, videoIdeasApi, setYouTubeConnected } from '@/lib/api';
import { cancelLocalAI } from '@/lib/local-ai';
import { googleClientId, startGoogleOAuth } from '@/lib/youtube/oauth';
import { defaultFlowStyleForNiche } from '@/lib/flow-extension';
import { studioWorkFromMarket, saveStudioWork, restoreStudioWorkIfMissing } from '@/lib/unified-studio';
import { manualTitleWork } from '@/lib/manual-topic';
import ManualTopicEntry from '@/components/studio/ManualTopicEntry';
import { newRobloxWork, saveRobloxWork } from '@/lib/roblox/work';
import { streamCompetitorResearch, validateTopicVideos, composioYouTube, connectComposioWithConsent, type YouTubeProvider, type CompetitorAnalysis, type MarketVideoPreview } from '@/lib/youtube/marketing-mcp';
import MarketVideoGrid from './MarketVideoGrid';
import { isLikelyIllustratedHorror } from '@/lib/horror-format.mjs';
import { groundedIdea, lifetimeViewsPerDay, matchingTopicVideos, topicEvidenceMetrics } from '@/lib/grounded-idea';
import type { AIAnalysisResponse, ResearchResult, VideoIdea, VideoIdeasResponse } from '@/types';
import { defaultGeminiVoiceId } from '@/lib/gemini-tts';
import { findSourcedCandidates, rankReferenceVideos, referenceVideoRelativeViews } from '@/lib/sourced-idea';
import { createCompetitorIdea, optionalCompetitorArticles, attachCompetitorResearch } from '@/lib/documentary-idea';

const niches = [{ id:'vault_verse', name:'2D Animation · Illustrated Documentary' },{ id:'entire_history', name:'To\u2018liq tarix (hujjatli film)' },{ id:'war_stories', name:'Urush hikoyalari' },{ id:'horror', name:'Qo\u2018rqinchli hikoyalar' },{ id:'horror_espanol', name:'Ispancha qo\u2018rqinchli hikoyalar' },{ id:'roblox', name:'Roblox (o\u2018yin videolari)' },{ id:'alien_dance', name:'Alien Dance (bolalar uchun raqs)' }];
type Duration = 'any' | 'medium' | 'long';
type PartialResult = { provider:YouTubeProvider; niche:string; days:number; duration:Duration; market:CompetitorAnalysis; analysis?:AIAnalysisResponse; idea?:VideoIdea; ideaOptions?:VideoIdeasResponse; candidate?:VideoIdea; sources?:NonNullable<ResearchResult['videos']>; topicVideos?:NonNullable<ResearchResult['videos']>; warnings?:string[] };
const fmt=(value:number)=>new Intl.NumberFormat('en-US').format(value);

export default function McpMarketAnalysis() {
  const router=useRouter();
  const [niche,setNiche]=useState('vault_verse'); const [days,setDays]=useState(30); const [duration,setDuration]=useState<Duration>('medium');
  const [data,setData]=useState<PartialResult|null>(null);
  const [provider,setProvider]=useState<YouTubeProvider>('free');
  const [aiMode,setAiMode]=useState<'server'|'local'>('server');
  const [composioStatus,setComposioStatus]=useState('Holati tekshirilmagan');
  const [composioUrl,setComposioUrl]=useState('');
  const [previewVideos,setPreviewVideos]=useState<MarketVideoPreview[]>([]);
  const [searching,setSearching]=useState(false);
  const [busy,setBusy]=useState(false); const [stage,setStage]=useState(''); const [error,setError]=useState('');
  const active=useRef(false);
  const run=async(replaceIdea=false)=>{
    if (active.current) return;
    const saved=data?.provider===provider && data.niche===niche && data.days===days && data.duration===duration && !data.idea ? data : null;
    const previous=replaceIdea && saved ? {...saved,candidate:undefined,sources:undefined,topicVideos:undefined,warnings:undefined} : saved;
    const referenceOnly = niche === 'vault_verse';
    const normalConfirmation = 'Tanlangan nisha uchun 35 tagacha formatga mos kanal qidiriladi. Har biridan siz belgilagan davr ichidagi ko\u2018pi bilan 8 ta video olinadi. ';
    const referenceNotice = referenceOnly ? 'Video sarlavhalari Wikinews va Wikipedia qidiruviga, tanlangan video mavzusi alohida YouTube qidiruviga yuboriladi. Server AI rejimida video nomlari va tahlil tanlangan AI xizmatiga yuboriladi; standart rejimda Groq, sozlangan boshqa xizmat yoki Pollinations zaxira bo\u2018lishi mumkin. Maqolalar bo\u2018lsa qo\u2018shimcha kontekst sifatida qidiriladi. ' : '';
    const aiNotice = aiMode === 'local'
      ? 'AI tahlili va g\u2018oya shu brauzerda bajariladi; model fayllari internetdan yuklanadi. 8 tagacha video nomi va topilgan maqola parchalari ishlatiladi; transkript va rasmlar ko\u2018rilmaydi. Bu ancha sekin bo\u2018lishi mumkin. Ssenariy va boshqa bosqichlar alohida AI xizmatini talab qiladi. '
      : 'Ochiq ma\u2019lumotlar tanlangan AI xizmatiga yuboriladi; YouTube yoki AI kvotasi/xarajati bo\u2018lishi mumkin. ';
    if (!window.confirm((provider === 'composio' ? 'Composio qidiruv so\u2018rovlari va YouTube natijalarini qayta ishlaydi; hisobingizdagi kvota yoki xarajat bo\u2018lishi mumkin. ' : provider === 'shared' ? 'Saytning umumiy YouTube API kvotasi ishlatiladi. ' : '') + (previous ? 'Saqlangan MCP natijasi ishlatiladi. ' : referenceOnly ? 'Faqat uchta etalon kanalning ochiq videolari olinadi. ' : normalConfirmation) + referenceNotice + aiNotice + 'Davom etilsinmi?')) return;
    active.current=true; setBusy(true); setError('');
    if (!previous) { setData(null); setPreviewVideos([]); }
    try {
      let current=previous;
      if (!current) {
        setStage(referenceOnly ? 'Uchta etalon kanalning eng so\u2018nggi videolari olinmoqda\u2026' : 'MCP YouTube kanallari va videolarini qidirmoqda\u2026');
        setSearching(true);
        const market=await streamCompetitorResearch(niche,days, update => {
          setStage(referenceOnly ? `Etalon kanallar tekshirilmoqda: ${update.completed}/${update.total}. Videolar quyida ko\u2018rinadi.` : `Kanallar qidirilmoqda: ${update.completed}/${update.total}. Topilgan videolar quyida ko\u2018rinadi.`);
          setPreviewVideos(existing => {
            const items = new Map(existing.map(video => [video.videoId, video]));
            for (const video of update.videos) items.set(video.videoId, video);
            return Array.from(items.values()).slice(0,180);
          });
        }, undefined, duration, provider);
        setSearching(false);
        current={provider,niche,days,duration,market}; setData(current);
      }
      if (!current.analysis) {
        setStage(aiMode === 'local' ? 'Lokal AI ishga tushmoqda\u2026' : 'Topilgan ma\u2019lumotlar AI bilan tahlil qilinmoqda\u2026');
        const analysis=aiMode === 'local' ? await (await import('@/lib/local-ai')).localAnalyze(current.market.research, setStage) : await aiApi.analyze(current.market.research);
        current={...current,analysis}; setData(current);
      }
      if (current.niche === 'vault_verse' && !current.candidate) {
        setStage('Raqobatchi videolari mavzusidan bitta g\u2018oya tayyorlanmoqda\u2026');
        const selected = await createCompetitorIdea(current.market.research,current.analysis!.analysis,aiMode,setStage);
        setStage('Tanlangan mavzu uchun maqolalar qo\u2018shimcha qidirilmoqda\u2026');
        const articles = await optionalCompetitorArticles(current.market.research,selected,findSourcedCandidates);
        current = { ...current, market: { ...current.market, research: attachCompetitorResearch(current.market.research,selected,articles) }, candidate:selected.idea, ideaOptions:selected.ideas, sources:[selected.video], warnings:[...(current.warnings ?? []),'Raqobatchi sarlavhasi faqat mavzu, fakt yoki mualliflik huquqi kafolati emas. Voqea va da\u2019volarni mustaqil manbadan tekshiring.', ...(!articles.wikinews ? ['Mos maqola topilmadi yoki qidirib bo\u2018lmadi; g\u2018oya tasdiqlangan voqea deb ko\u2018rsatilmaydi.'] : [])] };
        setData(current);
      }
      if (!current.candidate) {
        setStage(aiMode === 'local' ? 'Lokal AI ishga tushmoqda\u2026' : 'Bitta video g\u2018oyasi tayyorlanmoqda\u2026');
        const result=aiMode === 'local' ? await (await import('@/lib/local-ai')).localIdeas(current.market.research,current.analysis!.analysis,setStage) : await videoIdeasApi.generate(current.market.research,current.analysis!.analysis);
        const supported = groundedIdea(result,current.market.research);
        if (supported) { current={...current,ideaOptions:result,candidate:supported.idea,sources:supported.sources}; }
        else {
          const fallback = (result.topIdeas?.length ? result.topIdeas : (result.ideas ?? [])).find(idea => idea && typeof idea.title === 'string' && idea.title.trim());
          if (!fallback) throw new Error('AI hech qanday g\u2018oya qaytarmadi. Qayta urinib ko\u2018ring.');
          const top = [...(current.market.research.videos ?? [])].sort((a,b)=>(b.viewCount||0)-(a.viewCount||0)).slice(0,3);
          current={...current,ideaOptions:result,candidate:fallback,sources:top,warnings:[...(current.warnings ?? []),'AI g\u2018oyasi topilgan aniq video bilan to\u2018g\u2018ridan-to\u2018g\u2018ri bog\u2018lanmadi. Quyidagi manbalar \u2014 namunadagi eng ko\u2018p ko\u2018rilgan videolar.']};
        }
        setData(current);
      }
      if (!current.idea) {
        const warnings = [...(current.warnings ?? [])];
        let matches: NonNullable<ResearchResult['videos']> | undefined;
        const query = current.niche === 'vault_verse' ? current.market.research.competitorIdea?.title || current.candidate!.title : current.candidate!.title;
        setStage('G\u2018oya mavzusi YouTube\u2019da alohida qidirilmoqda\u2026');
        try {
          const found = await validateTopicVideos(query, days, duration, undefined, provider);
          matches = matchingTopicVideos(query.slice(0,120), found);
          if (current.niche === 'horror' || current.niche === 'horror_espanol') matches = matches.filter(isLikelyIllustratedHorror);
          if (current.niche !== 'vault_verse') {
            const evidence = topicEvidenceMetrics(matches, current.market.research.videos ?? []);
            if (!evidence.sufficient) warnings.push('Ogohlantirish: qidiruv namunasida mavzuga mos dalil kam. G\u2018oyani o\u2018zingiz tekshiring.');
          }
        } catch (e) {
          warnings.push(`YouTube mavzu qidiruvi bajarilmadi (${e instanceof Error ? e.message : 'xato'}). Qidiruv hajmi noma\u2019lum.`);
        }
        current={...current,topicVideos:matches,warnings,idea:current.candidate}; setData(current);
      }
      setStage('Tahlil tayyor.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Tahlil tugamadi.'); setStage(''); }
    finally { active.current=false; setBusy(false); setSearching(false); }
  };
  const connect=()=>{
    const id=googleClientId();
    if (!id) { setError('Google Client ID sozlanmagan. YouTube sozlamalarida to\u2018ldiring.'); return; }
    try { setYouTubeConnected(true); if (!startGoogleOAuth(id)) setError('Google ulanishini boshlab bo\u2018lmadi.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Google ulanishini boshlab bo\u2018lmadi.'); }
  };
  const composioAction=async(action:'status'|'connect')=>{
    if (active.current) return;
    active.current=true; setBusy(true); setError(''); setComposioUrl('');
    try { const result=action==='connect' ? await connectComposioWithConsent() : await composioYouTube('status'); if (!result) return; setComposioStatus(result.connected ? 'YouTube ulangan' : 'YouTube hali ulanmagan'); if(result.url) setComposioUrl(result.url); }
    catch(e) { setError(e instanceof Error ? e.message : 'Composio ulanmadi.'); }
    finally {active.current=false;setBusy(false);}
  };
  const transfer=async()=>{
    if (active.current || !data?.market?.research) return;
    if (data.niche==='alien_dance' && data.idea) { router.push(`/dashboard/alien-dance?title=${encodeURIComponent(data.idea.title)}`); return; }
    if (data.niche==='roblox' && data.idea && data.analysis) {
      active.current=true; setBusy(true); setError('');
      try {
        const sources=(data.sources?.length ? data.sources : data.market.research.videos ?? []).slice(0,6).map(v=>({videoId:v.videoId,title:v.title,channelTitle:v.channelTitle,viewCount:v.viewCount}));
        const rw=newRobloxWork(crypto.randomUUID(),data.idea,sources,data.analysis.analysis.marketSummary);
        saveRobloxWork(rw);
        router.push(`/dashboard/roblox?work=${encodeURIComponent(rw.id)}`);
      } catch (e) { setError(e instanceof Error ? e.message : 'Ishni saqlab bo\u2018lmadi.'); active.current=false; setBusy(false); }
      return;
    }
    active.current=true; setBusy(true); setError('');
    try {
      const voice={language:'en' as const,voice:defaultGeminiVoiceId(data.niche),rate:0,pitch:0,volume:0};
      const generated = data.ideaOptions;
      const combinedIdeas = [...(generated?.ideas ?? []), ...(generated?.topIdeas ?? [])];
      const uniqueIdeas = Array.from(new Map(combinedIdeas.map(idea => [idea.id, idea])).values());
      const fallbackIdea = data.idea ?? data.candidate;
      const ideasForStudio:VideoIdeasResponse | undefined = !data.analysis ? undefined : uniqueIdeas.length
        ? { ideas: uniqueIdeas, topIdeas: generated?.topIdeas ?? [] }
        : fallbackIdea ? { ideas: [fallbackIdea], topIdeas: [] } : undefined;
      const work=studioWorkFromMarket(crypto.randomUUID(),voice,defaultFlowStyleForNiche(data.niche),data.niche,data.market.research,data.analysis,undefined,{days:data.days,publishedAfter:data.market.publishedAfter,publishedBefore:data.market.publishedBefore,channelCount:data.market.channels.length,averageChannelViews:data.market.averageChannelViews,topicQuery:data.topicVideos ? (data.niche==='vault_verse' ? data.market.research.competitorIdea?.title || data.candidate?.title : data.candidate?.title)?.slice(0,120) : undefined,topicVideos:data.topicVideos},ideasForStudio);
      await saveStudioWork(work);
      router.push(`/dashboard/studio?work=${encodeURIComponent(work.id)}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Tadqiqotni saqlab bo\u2018lmadi.'); active.current=false; setBusy(false); }
  };
  const startManualTitle = async (title: string) => {
    if (active.current) throw new Error('Avval joriy ish tugashini kuting.');
    if (niche === 'roblox' || niche === 'alien_dance') throw new Error('Bu yo\u2018nalish uchun alohida ish joyidan foydalaning.');
    active.current = true; setBusy(true); setError('');
    try {
      const voice = { language: 'en' as const, voice: defaultGeminiVoiceId(niche), rate: 0, pitch: 0, volume: 0 };
      const work = manualTitleWork(crypto.randomUUID(), voice, defaultFlowStyleForNiche(niche), niche, title);
      if (!await restoreStudioWorkIfMissing(work)) throw new Error('Yangi ish saqlanmadi; mavjud ish almashtirilmadi.');
      router.push(`/dashboard/studio?work=${encodeURIComponent(work.id)}`);
    } finally { active.current = false; setBusy(false); }
  };
  return <section className="card space-y-4" aria-label="Nisha va raqobatchilar tahlili">
    <div><p className="text-xs font-bold text-yellow-400">NISHA TAHLILI · YOUTUBE MARKETING MCP</p><h2 className="mt-1 text-lg font-bold text-white">Kanallarni solishtirish va video g\u2018oyalar</h2>
      <p className="mt-2 text-sm text-gray-300">Har bir nisha uchun o\u2018ziga mos videolar qidiriladi. Nisha o\u2018zgarganda eski videolar tozalanadi.</p></div>
    <div className="space-y-2 rounded-lg border border-white/10 p-3 text-xs text-gray-300"><label>Ulanish usuli<select className="field-input mt-1 block" value={provider} disabled={busy} onChange={e=>{setProvider(e.target.value as YouTubeProvider);setData(null);setPreviewVideos([]);setError('');}}><option value="free">Bepul manba (YouTube.js)</option><option value="shared">Saytning umumiy YouTube API\u2019si</option><option value="google">Google (mavjud ulanish)</option><option value="composio">Composio (sinov)</option></select></label>
      {provider === 'composio' && <><p>Bu bo\u2018limda Composio ommaviy qidiruvni amalga oshiradi; o\u2018z kanalingiz retentioni alohida bo\u2018limda mavjud. Shaxsiy sayt hisobi va server sozlamasi kerak; mehmon hisobi ishlamaydi.</p><p>{composioStatus}</p><div className="flex flex-wrap gap-3"><button type="button" disabled={busy} className="text-yellow-300 underline" onClick={()=>void composioAction('connect')}>Composio orqali ulash</button><button type="button" disabled={busy} className="text-yellow-300 underline" onClick={()=>void composioAction('status')}>Ulanishni tekshirish</button>{composioUrl && <a className="text-yellow-300 underline" href={composioUrl} target="_blank" rel="noopener noreferrer">Composio ulanish oynasini ochish</a>}</div><p>Ulashdan keyin bu sahifaga qaytib, \u00abUlanishni tekshirish\u00bbni bosing. Ulanishda so\u2018raladigan ruxsatlarni tekshiring: keng huquqlar kanalni boshqarish yoki yuklashga ham ruxsat berishi mumkin. Bu sinov faqat o\u2018qiydi.</p></>}
    </div>
    <div className="rounded-lg border border-white/10 p-3 text-xs text-gray-300"><label>AI tahlili va g\u2018oya<select className="field-input mt-1 block" value={aiMode} disabled={busy} onChange={e=>setAiMode(e.target.value as 'server'|'local')}><option value="server">Requesty AI</option></select></label></div>
    {(niche === 'horror' || niche === 'horror_espanol') && <p className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-100">2D Horror filtri avtomatik yoqilgan: sarlavha yoki kanal nomidagi animatsiya belgilariga qaraydi, Roblox, o\u2018yin, 3D va jonli suratga olingani ochiq yozilganlarni chiqaradi. Bu vizual tekshiruv emas: uslub mosligi kafolatlanmaydi va nomida belgi yo\u2018q mos videolar tushib qolishi mumkin. Natijani o\u2018zingiz tekshiring.</p>}
    <div className="flex flex-wrap items-end gap-3"><label className="text-xs text-gray-300">Nisha<select className="field-input mt-1 block" value={niche} disabled={busy} onChange={e=>{setNiche(e.target.value);setData(null);setPreviewVideos([]);setStage('');setError('');}}>{niches.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></label>
      <div className="text-xs text-gray-300"><span className="block">Video chiqqan davr</span><div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Video chiqqan davr">{[7,14,30,90,365].map(d=><button key={d} type="button" disabled={busy} aria-pressed={days===d} onClick={()=>{setDays(d);setData(null);setPreviewVideos([]);setStage('');setError('');}} className={`rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${days===d?'border-yellow-400 bg-yellow-400/15 text-yellow-200':'border-white/15 bg-white/5 text-gray-300 hover:border-yellow-400/60 hover:text-white'}`}>{d} kun</button>)}</div></div>
      <label className="text-xs text-gray-300">Video turi<select className="field-input mt-1 block" value={duration} disabled={busy} onChange={e=>{setDuration(e.target.value as Duration);setData(null);setPreviewVideos([]);}}><option value="any">Har qanday</option><option value="medium">4\u201320 daqiqa (Shorts emas)</option><option value="long">20+ daqiqa</option></select></label></div>
    <button type="button" disabled={busy} onClick={()=>void run()} className="rounded-lg bg-yellow-400 px-5 py-2.5 text-sm font-bold text-black transition hover:bg-yellow-300 disabled:opacity-50">{busy ? 'Ishlayapti\u2026' : 'Tahlilni davom ettirish'}</button>
    {error && <p className="text-sm text-red-400">{error}</p>}
    {stage && <p className="text-sm text-yellow-300">{stage}</p>}
    {(previewVideos.length > 0 || searching) && <MarketVideoGrid videos={previewVideos} searching={searching}/>}
    {data?.analysis && <div className="rounded-lg border border-white/10 p-4"><h3 className="font-bold text-white">Trendlar</h3><p className="mt-2 text-sm text-gray-300">{data.analysis.analysis.trendSummary || data.analysis.analysis.marketSummary}</p>{data.analysis.analysis.trendingTopics && <ul className="mt-2 list-disc pl-5 text-sm text-gray-300">{data.analysis.analysis.trendingTopics.map((t,i)=><li key={i}>{t}</li>)}</ul>}</div>}
  </section>;
}
