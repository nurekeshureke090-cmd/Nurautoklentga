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

const niches = [{ id:'vault_verse', name:'2D Animation · Illustrated Documentary' },{ id:'entire_history', name:'To‘liq tarix (hujjatli film)' },{ id:'war_stories', name:'Urush hikoyalari' },{ id:'horror', name:'Qo‘rqinchli hikoyalar' },{ id:'horror_espanol', name:'Ispancha qo‘rqinchli hikoyalar' },{ id:'roblox', name:'Roblox (o‘yin videolari)' },{ id:'alien_dance', name:'Alien Dance (bolalar uchun raqs)' }];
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
  const run=async(replaceIdea=false, modeOverride?: 'server' | 'local')=>{
    const selectedAiMode = modeOverride ?? aiMode;
    if (active.current) return;
    const saved=data?.provider===provider && data.niche===niche && data.days===days && data.duration===duration && !data.idea ? data : null;
    const previous=replaceIdea && saved ? {...saved,candidate:undefined,sources:undefined,topicVideos:undefined,warnings:undefined} : saved;
    const referenceOnly = niche === 'vault_verse';
    const normalConfirmation = 'Tanlangan nisha uchun 35 tagacha formatga mos kanal qidiriladi. Har biridan siz belgilagan davr ichidagi ko‘pi bilan 8 ta video olinadi. ';
    const referenceNotice = referenceOnly ? 'Video sarlavhalari Wikinews va Wikipedia qidiruviga, tanlangan video mavzusi alohida YouTube qidiruviga yuboriladi. Server AI rejimida video nomlari va tahlil tanlangan AI xizmatiga yuboriladi; standart rejimda Groq, sozlangan boshqa xizmat yoki Pollinations zaxira bo‘lishi mumkin. Maqolalar bo‘lsa qo‘shimcha kontekst sifatida qidiriladi. ' : '';
    const aiNotice = selectedAiMode === 'local'
      ? 'AI tahlili va g‘oya shu brauzerda bajariladi; model fayllari internetdan yuklanadi. 8 tagacha video nomi va topilgan maqola parchalari ishlatiladi; transkript va rasmlar ko‘rilmaydi. Bu ancha sekin bo‘lishi mumkin. Ssenariy va boshqa bosqichlar alohida AI xizmatini talab qiladi. '
      : 'Ochiq ma’lumotlar tanlangan AI xizmatiga yuboriladi; YouTube yoki AI kvotasi/xarajati bo‘lishi mumkin. ';
    if (!window.confirm((provider === 'composio' ? 'Composio qidiruv so‘rovlari va YouTube natijalarini qayta ishlaydi; hisobingizdagi kvota yoki xarajat bo‘lishi mumkin. ' : provider === 'shared' ? 'Saytning umumiy YouTube API kvotasi ishlatiladi. ' : '') + (previous ? 'Saqlangan MCP natijasi ishlatiladi. ' : referenceOnly ? 'Faqat uchta etalon kanalning ochiq videolari olinadi. ' : normalConfirmation) + referenceNotice + aiNotice + 'Davom etilsinmi?')) return;
    active.current=true; setBusy(true); setError('');
    if (!previous) { setData(null); setPreviewVideos([]); }
    try {
      let current=previous;
      if (!current) {
        setStage(referenceOnly ? 'Uchta etalon kanalning eng so‘nggi videolari olinmoqda…' : 'MCP YouTube kanallari va videolarini qidirmoqda…');
        setSearching(true);
        const market=await streamCompetitorResearch(niche,days, update => {
          setStage(referenceOnly ? `Etalon kanallar tekshirilmoqda: ${update.completed}/${update.total}. Videolar quyida ko‘rinadi.` : `Kanallar qidirilmoqda: ${update.completed}/${update.total}. Topilgan videolar quyida ko‘rinadi.`);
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
        setStage(selectedAiMode === 'local' ? 'Lokal AI ishga tushmoqda…' : 'Topilgan ma’lumotlar AI bilan tahlil qilinmoqda…');
        const analysis=selectedAiMode === 'local' ? await (await import('@/lib/local-ai')).localAnalyze(current.market.research, setStage) : await aiApi.analyze(current.market.research);
        current={...current,analysis}; setData(current);
      }
      if (current.niche === 'vault_verse' && !current.candidate) {
        setStage('Raqobatchi videolari mavzusidan bitta g‘oya tayyorlanmoqda…');
        const selected = await createCompetitorIdea(current.market.research,current.analysis!.analysis,selectedAiMode,setStage);
        setStage('Tanlangan mavzu uchun maqolalar qo‘shimcha qidirilmoqda…');
        const articles = await optionalCompetitorArticles(current.market.research,selected,findSourcedCandidates);
        current = { ...current, market: { ...current.market, research: attachCompetitorResearch(current.market.research,selected,articles) }, candidate:selected.idea, ideaOptions:selected.ideas, sources:[selected.video], warnings:[...(current.warnings ?? []),'Raqobatchi sarlavhasi faqat mavzu, fakt yoki mualliflik huquqi kafolati emas. Voqea va da’volarni mustaqil manbadan tekshiring.', ...(!articles.wikinews ? ['Mos maqola topilmadi yoki qidirib bo‘lmadi; g‘oya tasdiqlangan voqea deb ko‘rsatilmaydi.'] : [])] };
        setData(current);
      }
      if (!current.candidate) {
        setStage(selectedAiMode === 'local' ? 'Lokal AI ishga tushmoqda…' : 'Bitta video g‘oyasi tayyorlanmoqda…');
        const result=selectedAiMode === 'local' ? await (await import('@/lib/local-ai')).localIdeas(current.market.research,current.analysis!.analysis,setStage) : await videoIdeasApi.generate(current.market.research,current.analysis!.analysis);
        const supported = groundedIdea(result,current.market.research);
        if (supported) { current={...current,ideaOptions:result,candidate:supported.idea,sources:supported.sources}; }
        else {
          // Never stop here: fall back to the model's first idea and show the top sample videos as context.
          const fallback = (result.topIdeas?.length ? result.topIdeas : (result.ideas ?? [])).find(idea => idea && typeof idea.title === 'string' && idea.title.trim());
          if (!fallback) throw new Error('AI hech qanday g‘oya qaytarmadi. Qayta urinib ko‘ring.');
          const top = [...(current.market.research.videos ?? [])].sort((a,b)=>(b.viewCount||0)-(a.viewCount||0)).slice(0,3);
          current={...current,ideaOptions:result,candidate:fallback,sources:top,warnings:[...(current.warnings ?? []),'AI g‘oyasi topilgan aniq video bilan to‘g‘ridan-to‘g‘ri bog‘lanmadi. Quyidagi manbalar — namunadagi eng ko‘p ko‘rilgan videolar.']};
        }
        setData(current);
      }
      if (!current.idea) {
        const warnings = [...(current.warnings ?? [])];
        let matches: NonNullable<ResearchResult['videos']> | undefined;
        const query = current.niche === 'vault_verse' ? current.market.research.competitorIdea?.title || current.candidate!.title : current.candidate!.title;
        setStage('G‘oya mavzusi YouTube’da alohida qidirilmoqda…');
        try {
          const found = await validateTopicVideos(query, days, duration, undefined, provider);
          matches = matchingTopicVideos(query.slice(0,120), found);
          if (current.niche === 'horror' || current.niche === 'horror_espanol') matches = matches.filter(isLikelyIllustratedHorror);
          if (current.niche !== 'vault_verse') {
            const evidence = topicEvidenceMetrics(matches, current.market.research.videos ?? []);
            if (!evidence.sufficient) warnings.push('Ogohlantirish: qidiruv namunasida mavzuga mos dalil kam. G‘oyani o‘zingiz tekshiring.');
          }
        } catch (e) {
          warnings.push(`YouTube mavzu qidiruvi bajarilmadi (${e instanceof Error ? e.message : 'xato'}). Qidiruv hajmi noma’lum.`);
        }
        current={...current,topicVideos:matches,warnings,idea:current.candidate}; setData(current);
      }
      setStage('Tahlil tayyor.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Tahlil tugamadi.'); setStage(''); }
    finally { active.current=false; setBusy(false); setSearching(false); }
  };
  const connect=()=>{
    const id=googleClientId();
    if (!id) { setError('Google Client ID sozlanmagan. YouTube sozlamalarida to‘ldiring.'); return; }
    try { setYouTubeConnected(true); if (!startGoogleOAuth(id)) setError('Google ulanishini boshlab bo‘lmadi.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Google ulanishini boshlab bo‘lmadi.'); }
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
    // The research can be saved even when the AI provider is temporarily unavailable.
    if (data.niche==='alien_dance' && data.idea) { router.push(`/dashboard/alien-dance?title=${encodeURIComponent(data.idea.title)}`); return; }
    if (data.niche==='roblox' && data.idea && data.analysis) {
      active.current=true; setBusy(true); setError('');
      try {
        const sources=(data.sources?.length ? data.sources : data.market.research.videos ?? []).slice(0,6).map(v=>({videoId:v.videoId,title:v.title,channelTitle:v.channelTitle,viewCount:v.viewCount}));
        const rw=newRobloxWork(crypto.randomUUID(),data.idea,sources,data.analysis.analysis.marketSummary);
        saveRobloxWork(rw);
        router.push(`/dashboard/roblox?work=${encodeURIComponent(rw.id)}`);
      } catch (e) { setError(e instanceof Error ? e.message : 'Ishni saqlab bo‘lmadi.'); active.current=false; setBusy(false); }
      return;
    }
    active.current=true; setBusy(true); setError('');
    try {
      const voice={language:'en' as const,voice:defaultGeminiVoiceId(data.niche),rate:0,pitch:0,volume:0};
      const generated = data.ideaOptions;
      const combinedIdeas = [...(generated?.ideas ?? []), ...(generated?.topIdeas ?? [])];
      const uniqueIdeas = Array.from(new Map(combinedIdeas.map(idea => [idea.id, idea])).values());
      const fallbackIdea = data.idea ?? data.candidate;
      // A work without analysis must remain resumable via Studio's research button.
      const ideasForStudio:VideoIdeasResponse | undefined = !data.analysis ? undefined : uniqueIdeas.length
        ? { ideas: uniqueIdeas, topIdeas: generated?.topIdeas ?? [] }
        : fallbackIdea ? { ideas: [fallbackIdea], topIdeas: [] } : undefined;
      const work=studioWorkFromMarket(crypto.randomUUID(),voice,defaultFlowStyleForNiche(data.niche),data.niche,data.market.research,data.analysis,undefined,{days:data.days,publishedAfter:data.market.publishedAfter,publishedBefore:data.market.publishedBefore,channelCount:data.market.channels.length,averageChannelViews:data.market.averageChannelViews,topicQuery:data.topicVideos ? (data.niche==='vault_verse' ? data.market.research.competitorIdea?.title || data.candidate?.title : data.candidate?.title)?.slice(0,120) : undefined,topicVideos:data.topicVideos},ideasForStudio);
      await saveStudioWork(work);
      router.push(`/dashboard/studio?work=${encodeURIComponent(work.id)}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Tadqiqotni saqlab bo‘lmadi.'); active.current=false; setBusy(false); }
  };
  const startManualTitle = async (title: string) => {
    if (active.current) throw new Error('Avval joriy ish tugashini kuting.');
    if (niche === 'roblox' || niche === 'alien_dance') throw new Error('Bu yo‘nalish uchun alohida ish joyidan foydalaning.');
    active.current = true; setBusy(true); setError('');
    try {
      const voice = { language: 'en' as const, voice: defaultGeminiVoiceId(niche), rate: 0, pitch: 0, volume: 0 };
      const work = manualTitleWork(crypto.randomUUID(), voice, defaultFlowStyleForNiche(niche), niche, title);
      if (!await restoreStudioWorkIfMissing(work)) throw new Error('Yangi ish saqlanmadi; mavjud ish almashtirilmadi.');
      router.push(`/dashboard/studio?work=${encodeURIComponent(work.id)}`);
    } finally { active.current = false; setBusy(false); }
  };
  return <section className="card space-y-4" aria-label="Nisha va raqobatchilar tahlili">
    <div><p className="text-xs font-bold text-yellow-400">NISHA TAHLILI · YOUTUBE MARKETING MCP</p><h2 className="mt-1 text-lg font-bold text-white">Kanallarni solishtirish va video g‘oyalar</h2>
      <p className="mt-2 text-sm text-gray-300">2D Illustrated Documentary rejimida faqat sen tasdiqlagan uchta kanal — Faultline History, History in Minutes va Paper Billions — olinadi. Har birining ochiq yuklamalari tanlangan davr va davomiylik filtri bilan tekshiriladi; kanal statistikasi, Server AI bilan 6 tagacha transkript va thumbnail ko‘rib chiqilishi mumkin; lokal AI faqat video nomlarini oladi. Sana yoki davomiylik bo‘yicha tashqi qidiruv va boshqa kanal qo‘shish yo‘q.</p></div>
    <div className="space-y-2 rounded-lg border border-white/10 p-3 text-xs text-gray-300"><label>Ulanish usuli<select className="field-input mt-1 block" value={provider} disabled={busy} onChange={e=>{setProvider(e.target.value as YouTubeProvider);setData(null);setPreviewVideos([]);setError('');}}><option value="free">Bepul manba (YouTube.js)</option><option value="shared">Saytning umumiy YouTube API’si</option><option value="google">Google (mavjud ulanish)</option><option value="composio">Composio (sinov)</option></select></label>
      {provider === 'composio' && <><p>Bu bo‘limda Composio ommaviy qidiruvni amalga oshiradi; o‘z kanalingiz retentioni alohida bo‘limda mavjud. Shaxsiy sayt hisobi va server sozlamasi kerak; mehmon hisobi ishlamaydi.</p><p>{composioStatus}</p><div className="flex flex-wrap gap-3"><button type="button" disabled={busy} className="text-yellow-300 underline" onClick={()=>void composioAction('connect')}>Composio orqali ulash</button><button type="button" disabled={busy} className="text-yellow-300 underline" onClick={()=>void composioAction('status')}>Ulanishni tekshirish</button>{composioUrl && <a className="text-yellow-300 underline" href={composioUrl} target="_blank" rel="noopener noreferrer">Composio ulanish oynasini ochish</a>}</div><p>Ulashdan keyin bu sahifaga qaytib, «Ulanishni tekshirish»ni bosing. Ulanishda so‘raladigan ruxsatlarni tekshiring: keng huquqlar kanalni boshqarish yoki yuklashga ham ruxsat berishi mumkin. Bu sinov faqat o‘qiydi.</p></>}
    </div>
    <div className="rounded-lg border border-white/10 p-3 text-xs text-gray-300"><label>AI tahlili va g‘oya<select className="field-input mt-1 block" value={aiMode} disabled={busy} onChange={e=>setAiMode(e.target.value as 'server'|'local')}><option value="server">Server AI (mavjud)</option><option value="local">WebLLM — brauzerda, API kalitsiz (tajriba)</option></select></label>{aiMode === 'local' && <p className="mt-2 text-amber-200">Model birinchi marta shu saytda qayta yuklanadi (katta hajm, internet va WebGPU kerak). Sekin ishlashi va noto‘g‘ri javob berishi mumkin. Faqat 8 tagacha video nomi ishlatiladi; transkript yoki rasmlarni ko‘rmaydi. Ssenariy va boshqa bosqichlar server AI talab qiladi.</p>}</div>
    {(niche === 'horror' || niche === 'horror_espanol') && <p className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-100">2D Horror filtri avtomatik yoqilgan: sarlavha yoki kanal nomidagi animatsiya belgilariga qaraydi, Roblox, o‘yin, 3D va jonli suratga olingani ochiq yozilganlarni chiqaradi. Bu vizual tekshiruv emas: uslub mosligi kafolatlanmaydi va nomida belgi yo‘q mos videolar tushib qolishi mumkin. Natijani o‘zingiz tekshiring.</p>}
    <div className="flex flex-wrap items-end gap-3"><label className="text-xs text-gray-300">Nisha<select className="field-input mt-1 block" value={niche} disabled={busy} onChange={e=>setNiche(e.target.value)}>{niches.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></label>
      <div className="text-xs text-gray-300"><span className="block">Video chiqqan davr</span><div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Video chiqqan davr">{[7,14,30,90,365].map(d=><button key={d} type="button" disabled={busy} aria-pressed={days===d} onClick={()=>{setDays(d);setData(null);setPreviewVideos([]);setStage('');setError('');}} className={`rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${days===d?'border-yellow-400 bg-yellow-400/15 text-yellow-200':'border-white/15 bg-white/5 text-gray-300 hover:border-yellow-400/60 hover:text-white'}`}>{d} kun</button>)}</div></div>
      <label className="text-xs text-gray-300">Video turi<select className="field-input mt-1 block" value={duration} disabled={busy} onChange={e=>setDuration(e.target.value as Duration)}><option value="medium">4–20 daqiqa (Shorts emas)</option><option value="long">20 daqiqadan uzun</option><option value="any">Barcha davomiyliklar, jumladan Shorts</option></select></label>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={()=>void run()}>{data?.provider===provider && data.niche===niche && data.days===days && data.duration===duration && !data.idea?'Tahlilni davom ettirish':'Nishani tahlil qilish'}</button></div>
    <p className="text-xs text-gray-400">{provider === 'free' ? 'Bepul manba: ochiq YouTube sahifalaridan API kalitisiz o‘qiladi; xizmat cheklashi mumkin (YouTube.js). Layk soni qidiruvda yo‘q. ' : provider === 'shared' ? 'Umumiy sayt kaliti faqat ochiq YouTube qidiruvi uchun; shaxsiy sayt hisobi va server kvota himoyasi kerak, mehmon hisobi ishlamaydi. Saytning umumiy kvotasi sarflanadi. ' : provider === 'google' ? 'Google YouTube brauzer ruxsati kerak. ' : 'Composio orqali ulangan YouTube ruxsati kerak. '}Boshqa kanallarning yopiq analitikasi, CTR yoki tomosha davomiyligi olinmaydi. <Link className="text-yellow-300 underline" href="/dashboard/youtube">YouTube sozlamalari</Link>{provider === 'google' && <> · <button type="button" className="text-yellow-300 underline" disabled={busy} onClick={connect}>Google ruxsatini ulash</button></>}</p>
    {niche !== 'roblox' && niche !== 'alien_dance' ? <ManualTopicEntry disabled={busy} onContinue={startManualTitle}/> : <p className="text-xs text-gray-400">Bu yo‘nalish alohida ish joyidan foydalanadi; qo‘lda sarlavha kiritish u yerda mavjud imkoniyatlarga bog‘liq.</p>}
    {niche === 'vault_verse' && <p className="text-xs text-gray-400">2D rejimida ham davr va video turi filtri ishlaydi. Faqat @FaultlineHistory-t5l, @HistoryInMinsYT va @PaperBillionsTV kanallari raqobatchi sifatida tekshiriladi; g‘oya mavzusi alohida butun YouTube qidiruviga yuboriladi. Qidiruv hajmi noma’lum. {aiMode === 'local' ? 'Lokal AI faqat birinchi 8 ta video nomidan foydalanadi; transkript va rasmlarni ko‘rmaydi.' : 'AI matn transkriptlarini va mavjud bo‘lsa thumbnail rasmlarini ko‘rishi mumkin; bu to‘liq video kadrma-kadr tomosha qilish emas.'}</p>}
    {stage && <p role="status" className="text-sm text-yellow-200">{stage}</p>}{busy && aiMode === 'local' && stage.startsWith('Lokal') && <button type="button" className="btn btn-secondary btn-sm" onClick={cancelLocalAI}>Lokal AI’ni bekor qilish</button>}{error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    {error && aiMode === 'local' && data?.market?.research && /GPU|WebGPU|disposed|resurs|xotira/i.test(error) && <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-100"><p>Mahalliy WebGPU modeli to‘xtadi. Tadqiqot natijalari shu oynada saqlangan. Tugmani bossangiz, avval Server AI’ga ma’lumot yuborish haqida rozilik so‘raladi; tasdiqlasangiz, mavjud tadqiqotdan davom etadi va YouTube qayta qidirilmaydi.</p><button type="button" className="btn btn-secondary btn-sm mt-2" disabled={busy} onClick={() => { setAiMode('server'); void run(false, 'server'); }}>Server AI bilan davom ettirish</button></div>}
    {error && data?.market?.research && !data.idea && <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-4 space-y-2">
      <p className="text-sm font-semibold text-amber-200">Tahlil yoki maqola qidiruvi yakunlanmadi, lekin topilgan videolar tadqiqoti saqlanishi mumkin.</p>
      <p className="text-xs text-gray-300">Quyidagi tugma AI javobini kutmasdan keyingi studiya bosqichini ochadi. U yerda tadqiqot saqlanadi; xato bartaraf etilgach, g‘oya va ssenariyni shu tadqiqotdan davom ettirish mumkin.</p>
      <button type="button" className="btn btn-primary w-full justify-center" disabled={busy || !data?.market?.research} onClick={()=>void transfer()}>AI xatosisiz keyingi bosqichga o‘tish →</button>
    </div>}
    {!data && (searching || previewVideos.length > 0) && <MarketVideoGrid videos={previewVideos} searching={searching}/>}
    {data && <div className="space-y-4 rounded-lg border border-white/10 p-4">
      <p className="text-sm text-gray-200">{niches.find(n=>n.id===data.niche)?.name ?? data.niche} · {data.market.research.sampling?.mode === 'reference-channels-latest' ? 'Faqat etalon kanallarning eng so‘nggi yuklamalari · barcha davomiyliklar' : data.market.publishedAfter.slice(0,10) + ' — ' + data.market.publishedBefore.slice(0,10) + ' · ' + (data.duration === 'medium' ? '4–20 daqiqa' : data.duration === 'long' ? '20+ daqiqa' : 'Barcha davomiyliklar')} · {data.market.channels.length} ta kanal · {data.market.research.videoCount} ta video · kanal o‘rtachalarining o‘rtachasi: <strong>{fmt(data.market.averageChannelViews)}</strong> ko‘rish</p>
      {data.market.requestedDays && data.market.requestedDays !== data.market.days && <p className="text-xs text-amber-200">{data.market.requestedDays} kunda video juda kam chiqqani uchun davr avtomatik {data.market.days} kunga kengaytirildi. Katta tarix kanallari (Historically, Knowledgia kabi) har bir necha haftada bir video chiqaradi.</p>}
      <p className="text-xs text-gray-400">Barcha videolar o‘rtachasi: {fmt(data.market.research.averageViews)}. Ko‘rishlar — jami lifetime ko‘rishlar. {data.market.research.sampling?.mode === 'reference-channels-latest' ? `Transkript namunalari: ${data.market.research.videoTranscripts?.length ?? 0}/6 video · thumbnail namunalari: ${data.market.research.visualSamples?.length ?? 0}; lokal AI ulardan foydalanmaydi. Barcha ko‘rsatilgan videolar faqat uchta etalon kanaldan.` : 'Har bir kanal uchun tanlangan davr ichidagi ko‘pi bilan 8 ta mos video hisobga olinadi.'}</p>
      <details><summary className="cursor-pointer text-sm text-yellow-200">Kanallar va o‘rtacha ko‘rishlar</summary><ul className="mt-2 space-y-3 text-xs text-gray-300">{data.market.channels.map(c=><li key={c.id}><strong>{c.name}: {fmt(c.averageViews)} · {c.videoCount} video</strong><ul className="mt-1 space-y-1 pl-3">{c.videos.map(v=><li key={v.videoId}><a className="text-yellow-200 underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`} target="_blank" rel="noopener noreferrer">{v.title}</a> · {fmt(v.viewCount)} ko‘rish · {v.publishedAt.slice(0,10)}</li>)}</ul></li>)}</ul></details>
      {data.niche === 'vault_verse' && <details className="text-xs text-gray-300"><summary className="cursor-pointer text-yellow-200">Kanallar ichida nisbatan ko‘p ko‘rilgan namunalar</summary><p className="mt-1">Har kanalning tanlangan namunasidagi jami ko‘rishlar medianasiga nisbati; bu yangi o‘sish yoki qidiruv hajmi emas.</p><ul className="mt-2 space-y-1">{rankReferenceVideos(data.market.research).slice(0,3).map(v => <li key={v.videoId}><a className="text-yellow-300 underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`} target="_blank" rel="noopener noreferrer">{v.title}</a> · {v.channelTitle} · {fmt(v.viewCount)} ko‘rish · {referenceVideoRelativeViews(data.market.research,v) == null ? 'nisbat noma’lum' : `${referenceVideoRelativeViews(data.market.research,v)}× namuna medianasi`}</li>)}</ul></details>}
      <MarketVideoGrid videos={data.market.research.videos ?? []} searching={false}/>
      <p className="text-xs text-gray-400">{data.market.research.sampling?.mode === 'reference-channels-latest' ? 'Bu ro‘yxatda faqat Faultline History, History in Minutes va Paper Billions kanallarining mavjud eng so‘nggi ochiq videolari bor.' : 'Bu yerda topilgan namunaviy videolar ochiq ko‘rsatiladi (ko‘pi bilan 280 ta), butun YouTube katalogi emas.'}</p>
      {data.analysis && <p className="text-sm text-gray-200"><strong>AI xulosasi (tekshirish kerak): </strong>{data.analysis.analysis.marketSummary}</p>}
      {data.candidate && data.topicVideos && <div className="space-y-2 rounded-lg border border-white/10 bg-black/20 p-3"><p className="text-xs font-bold text-yellow-300">G‘OYA MAVZUSI BO‘YICHA ALOHIDA YOUTUBE QIDIRUVI</p><p className="text-sm text-gray-200">Qidiruv: “{(data.niche==='vault_verse' ? data.market.research.competitorIdea?.title || data.candidate.title : data.candidate.title).slice(0,120)}” · {data.topicVideos.length} ta mos natija · {topicEvidenceMetrics(data.topicVideos, data.market.research.videos ?? []).channelCount} ta kanal · eng ko‘p: {fmt(topicEvidenceMetrics(data.topicVideos, data.market.research.videos ?? []).peak)} · namuna medianasi: {fmt(topicEvidenceMetrics(data.topicVideos, data.market.research.videos ?? []).median)}</p><p className="text-xs text-gray-400">{data.niche==='vault_verse'?'Bu alohida ochiq YouTube qidiruvi, 25 tagacha natija. Aniq qidiruv hajmi yoki eng ko‘p qidirilgan mavzu ma’lum emas; ko‘rishlar qidiruv soni emas.':'Bu tanlangan davr va video turidagi birinchi 25 ta ochiq qidiruv natijasidan sarlavhada kamida ikki mavzu so‘zi mos kelganlari. Horror uchun shu natijalarga ham metadata bo‘yicha animatsiya filtri qo‘llanadi. Kamida ikki kanal va namuna medianasidan yuqori ko‘rish bo‘lsa, dalil kuchliroq hisoblanadi; aks holda g‘oya ogohlantirish bilan beriladi.'}</p><ul className="space-y-1 text-xs text-gray-300">{data.topicVideos.map(v=><li key={v.videoId}><a className="text-yellow-200 underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`} target="_blank" rel="noopener noreferrer">{v.title}</a> · {v.channelTitle} · {fmt(v.viewCount)} jami ko‘rish · {v.publishedAt.slice(0,10)}</li>)}</ul>{data.topicVideos.length===0 && <p className="text-xs text-gray-400">Sarlavhasi mos video topilmadi.</p>}{!data.idea && <button type="button" className="btn btn-secondary btn-sm" disabled={busy || data.niche !== niche || data.days !== days || data.duration !== duration} onClick={()=>void run(true)}>Boshqa g‘oya yaratish va tekshirish</button>}</div>}
      {data.idea && data.warnings?.map(w=><p key={w} className="text-xs text-amber-300">{w}</p>)}
      {data.idea && data.market.research.wikinews && data.market.research.wikipedia && <div className="rounded-lg border border-amber-400/30 p-4 text-sm text-gray-300"><p className="font-semibold text-yellow-200">Maqola manbalari</p><p className="mt-1 text-xs">Wikinews — arxiv xabari; Wikipedia — mavzu konteksti. Sana, voqea va faktlarni mustaqil tekshiring; foydalanishda mualliflarni, havolalarni va CC litsenziya talablarini saqlang. BBC ishlatilmadi.</p><ul className="mt-2 list-inside list-disc"><li><a className="text-yellow-300 underline" href={data.market.research.wikinews.article.url} target="_blank" rel="noopener noreferrer">{data.market.research.wikinews.article.title} · Wikinews</a></li>{data.market.research.wikipedia.articles.map(a=><li key={a.pageId}><a className="text-yellow-300 underline" href={a.url} target="_blank" rel="noopener noreferrer">{a.title} · Wikipedia</a></li>)}</ul></div>}
      {data.idea && <div className="space-y-3 rounded-lg border border-yellow-400/30 bg-yellow-400/5 p-4"><div><p className="text-xs font-bold text-yellow-300">TAVSIYA QILINGAN BITTA VIDEO</p><h3 className="mt-1 font-bold text-white">{data.idea.title}</h3></div><p className="text-sm text-gray-300">{data.idea.hook || data.idea.summary}</p>{data.niche === 'vault_verse' && data.idea.whyItWillWork && <p className="text-xs text-gray-400"><strong>{data.idea.whyItWillWork.startsWith('Offline fallback:') ? 'OFFLINE QORALAMA: ' : 'AI taxmini: '}</strong>{data.idea.whyItWillWork}</p>}<p className="text-xs text-gray-400">{data.niche === 'vault_verse' ? 'Bu raqobatchi videosining shu mavzusiga asoslangan AI taklifi. Video sarlavhasi dalil emas; voqea, da’volar va huquqlarni tekshiring. Ko‘rishlar kafolatlanmaydi.' : 'Bu — quyidagi videolardan ilhomlangan AI taklifi, trend yoki ko‘rishlar kafolati emas. Mavzu mosligini tekshiring:'}</p><ul className="space-y-1 text-xs text-gray-300">{data.sources?.map(video => <li key={video.videoId}><a className="text-yellow-200 underline" target="_blank" rel="noopener noreferrer" href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`}>{video.title}</a> · {video.channelTitle} · {fmt(video.viewCount)} jami ko‘rish · {video.publishedAt.slice(0,10)} · ~{fmt(lifetimeViewsPerDay(video,data.market.research.generatedAt) ?? 0)} ko‘rish/kun</li>)}</ul><p className="text-xs text-gray-500">Ko‘rish/kun = jami ko‘rish ÷ chiqqanidan beri kunlar (kamida 1 kun). Bu so‘nggi kunlardagi o‘sish yoki isbotlangan trend emas.</p><div className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3"><p className="text-xs font-bold text-emerald-200">KEYINGI BOSQICH · SSENARIY VA VIDEO YARATISH</p><p className="mt-1 text-xs text-gray-300">Tadqiqot, AI xulosasi va {data.ideaOptions?.ideas.length ?? 0} ta video g‘oya saqlanadi. Keyingi oynada g‘oyalardan birini tanlab, shu tadqiqot asosida ssenariy yaratasan.</p><button type="button" className="btn btn-primary mt-3 w-full justify-center" disabled={busy} onClick={()=>void transfer()}>{data.niche==='roblox'?'Keyingi bosqichga o‘tish: o‘yin va montaj':data.niche==='alien_dance'?'Keyingi bosqichga o‘tish: Alien Dance':'Tadqiqotni saqlash va g‘oyalarni tanlash →'}</button></div></div>}
    </div>}
  </section>;
}
