'use client';

import { listCloudStudioWorks, loadCloudStudioWork, saveCloudStudioWork, saveCloudStudioVideo, loadCloudStudioVideo } from '@/lib/studio-media-cloud';
import { HISTORY_LONG_TITLE, historyLongScript, historyLongImages, longChapterName } from '@/lib/history-long-film';
import { HISTORY_SAMPLE_TITLE, historySampleScript, historySampleImages } from '@/lib/history-export-sample';
import { addArchivePortraits } from '@/lib/archive-photos';
import { prepareHistoryPortraits } from '@/lib/docu/portrait-cutouts';
import { prepareHistoricalMaps } from '@/lib/docu/historical-maps';
import { historyNarrationIssues, historyScriptFromNarration } from '@/lib/docu/history-narration';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Film, FolderPlus, Loader2, Sparkles } from 'lucide-react';
import { aiApi, audioApi, audioFileUrl, imageApi, imageFileUrl, scriptApi, toAiStudioVoiceId, videoIdeasApi } from '@/lib/api';
import { geminiStyleForNiche } from '@/lib/gemini-tts';
import { generatePiperSample, generatePiperVoiceover, PIPER_VOICE } from '@/lib/piper-tts';
import { aiStudioBridgeMessage, aiStudioBridgeReady } from '@/lib/aistudio-tts';
import { usePipeline } from '@/context/PipelineContext';
import ImageOrderReview from '@/components/dashboard/ImageOrderReview';
import StudioCinematicCards from '@/components/studio/StudioCinematicCards';
import StudioUpload from '@/components/studio/StudioUpload';
import ExperientialSettings from '@/components/ai/ExperientialSettings';
import StudioThumbnail from '@/components/studio/StudioThumbnail';
import StudioCodedHorror from '@/components/studio/StudioCodedHorror';
import StudioFlowResume from '@/components/studio/StudioFlowResume';
import StudioFlowManualMedia from '@/components/studio/StudioFlowManualMedia';
import StudioVisualMode from '@/components/studio/StudioVisualMode';
import ManualTopicEntry from '@/components/studio/ManualTopicEntry';
import { manualTitleWork } from '@/lib/manual-topic';
import { canStartImageFlow, confirmHorrorImageFlow, studioVisualMode } from '@/lib/studio-visual-mode';
import { appendExplicitFlowMedia } from '@/lib/flow-manual-media';
import StudioEffects from '@/components/studio/StudioEffects';
import { applyMotionClips, applyStickFigures, automaticStudioCues, planStudioSfx, retainedStudioFigures, type StudioSfxTrack } from '@/lib/studio-effects';
import { studioSfxSources } from '@/lib/studio-sfx';
import { appendMissingFlowMedia, reuseExistingFlowMedia } from '@/lib/flow-missing';
import StudioVeoIntro from '@/components/studio/StudioVeoIntro';
import { placeIntroClips } from '@/lib/veo-intro';
import { transcribeWords } from '@/lib/word-sync';
import YouTubeMarketingMcp from '@/components/studio/YouTubeMarketingMcp';
import RemotionPreview from '@/components/montage/RemotionPreview';
import { useMp4Export } from '@/components/montage/useMp4Export';
import { imageOrderSlots } from '@/lib/image-order';
import { applyCinematicCards, type CinematicCardSelection } from '@/lib/cinematic-card';
import { applyDocumentaryMotion } from '@/lib/documentary-motion';
import { applyBeatLabels, applyFilmLook, filmLookForNiche } from '@/lib/archival-film';
import { buildFlowMasterTemplate, cleanSceneDescription, defaultFlowStyleForNiche, flowHeaderForTitle, isDefaultFlowStyle, outdatedBridgeMessage, outdatedChromeBridge, pingExtension, upgradeLegacyFlowStyle, runFlow, type FlowItem, type FlowMedia } from '@/lib/flow-extension';
import { mergeSuggestedCards, suggestCinematicCards } from '@/lib/auto-cinematic-cards';
import { buildFlowResults } from '@/lib/flow-media-results';
import { vaultSourceMaterial, vaultFlowItems } from '@/lib/vault-documentary';
import { researchNicheLabel } from '@/lib/research-niche';
import { buildSynchronizedTimeline, measureAudioDuration, narrationOf, scriptSignature, type SyncTimeline } from '@/lib/synchronized-timeline';
import { getCompetitorResearch, validateTopicVideos, type YouTubeProvider, type MarketVideoPreview } from '@/lib/youtube/marketing-mcp';
import MarketVideoGrid from '@/components/analytics/MarketVideoGrid';
import { listStudioWorks, loadStudioWork, newStudioWork, saveStudioWork, scriptWithMeasuredAudio, studioWorkForNewVoice, studioWorkForNewScript, studioWorkForStickmanImages, restoreStudioWorkIfMissing, scriptReviewWarnings, studioResearchProvider, resolveStudioWorkId, type StudioWork, type StudioWorkSummary } from '@/lib/unified-studio';
import { optionalScriptWikipedia } from '@/lib/script-sources';
import { findSourcedCandidates, sourceMatchesIdea } from '@/lib/sourced-idea';
import { createCompetitorIdea, optionalCompetitorArticles, attachCompetitorResearch } from '@/lib/documentary-idea';
import { applyCompetitorMontage, historyFlowItems, isHistoryNiche, visualRole } from '@/lib/docu/plan';
import { compactResearch } from '@/lib/compact-research';
import { matchingTopicVideos } from '@/lib/grounded-idea';
import type { AudioLanguageCode, AudioLanguages, VideoIdea, VoiceSettings, VoiceoverPart } from '@/types';

const defaultVoice: VoiceSettings = { language: 'en', voice: PIPER_VOICE, rate: 0, pitch: 0, volume: 0 };
const niches = [
  { id: 'entire_history', label: 'To‘liq tarix (hujjatli film)' }, { id: 'vault_verse', label: '2D Animation' }, { id: 'horror', label: 'Qo‘rqinchli hikoyalar' },
  { id: 'horror_espanol', label: 'Ispancha qo‘rqinchli hikoyalar' }, { id: 'war_stories', label: 'Urush hikoyalari' },
];
const field = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
const section = 'rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6';

export default function UnifiedStudioPage() {
  const pipeline = usePipeline();
  const [work, setWork] = useState<StudioWork | null>(null);
  const workRef = useRef<StudioWork | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const operation = useRef(false);
  const [matching, setMatching] = useState(false);
  const [researchDays, setResearchDays] = useState(30);
  const [researchProvider,setResearchProvider]=useState<YouTubeProvider>('free');
  const [aiMode,setAiMode]=useState<'server'|'local'>('server');
  const [researchPreview,setResearchPreview]=useState<MarketVideoPreview[]>([]);
  const [works, setWorks] = useState<StudioWorkSummary[]>([]);
  const [languages, setLanguages] = useState<AudioLanguages | null>(null);
  const [busy, setBusy] = useState('');
  const [showHorrorFlow, setShowHorrorFlow] = useState(false);
  const [progress, setProgress] = useState('');
  const [historyEdit, setHistoryEdit] = useState<{ workId: string; text: string } | null>(null);
  const [piperSample, setPiperSample] = useState('');
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState('');
  const cloudWorks = useRef(new Set<string>());
  const cloudSummaries = useRef<StudioWorkSummary[]>([]);
  const [cloudId,setCloudId] = useState<string|null>(null);
  const volatileWork = useRef<string | null>(null);
  const [volatileId, setVolatileId] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<(SyncTimeline & { sfxTracks: StudioSfxTrack[] }) | null>(null);
  const [previewPosition, setPreviewPosition] = useState<number | null>(null);
  const [videoOutdated, setVideoOutdated] = useState(false);
  const mp4 = useMp4Export();

  useEffect(() => {
    if (!volatileId) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [volatileId]);

  const refreshList = useCallback(async () => {
    const local = await listStudioWorks().catch(()=>[] as StudioWorkSummary[]);
    const remote = await listCloudStudioWorks().catch(()=>cloudSummaries.current);
    cloudSummaries.current = remote;
    const merged = new Map(local.map(item=>[item.id,item]));
    for(const item of remote){if(!merged.has(item.id) || item.updatedAt >= merged.get(item.id)!.updatedAt) merged.set(item.id,item);}
    const list = [...merged.values()].sort((a,b)=>b.updatedAt-a.updatedAt);
    setWorks(list); return list;
  }, []);
  const loadAny = async (id:string) => {
    const local = await loadStudioWork(id).catch(()=>null);
    const remote = cloudSummaries.current.find(item=>item.id===id);
    if(remote && (!local || remote.updatedAt>=local.updatedAt)){
      const loaded=await loadCloudStudioWork(id);
      cloudWorks.current.add(id);setCloudId(id);return loaded;
    }
    setCloudId(null);return local;
  };
  const enableCloud = async () => {
    if(operation.current||busy||matching||!workRef.current)return;
    if(!window.confirm('Joriy ish, uning rasm va ovoz fayllari hamda keyingi MP4 shaxsiy Google hisobingizga bog‘langan shifrlangan MongoDB xotirasiga yuboriladi. Davom etilsinmi?'))return;
    operation.current=true;setBusy('cloud');setError('');
    try{
      const current=workRef.current;await writes.current.catch(()=>{});
      await saveCloudStudioWork(current,setProgress);
      cloudWorks.current.add(current.id);setCloudId(current.id);volatileWork.current=null;setVolatileId(null);writes.current=Promise.resolve();
      setStorageError('');await refreshList();setProgress('Loyiha va media bulutga saqlandi.');
    }catch(e){setError(e instanceof Error?e.message:'Bulutga saqlanmadi.');}
    finally{operation.current=false;setBusy('');}
  };
  const restoreCloudVideo=async()=>{
    if(!workRef.current||busy||matching||operation.current)return;
    const current=workRef.current;operation.current=true;setBusy('cloud-video');setError('');
    try{setProgress('Bulutdagi MP4 yuklanmoqda…');const video=await loadCloudStudioVideo(current.id);mp4.restore(video.blob,video.fileName);setVideoOutdated(video.revision!==current.updatedAt);setProgress('MP4 bulutdan tiklandi.');}
    catch(e){setError(e instanceof Error?e.message:'Video topilmadi.');}
    finally{setBusy('');operation.current=false;}
  };
  const update = useCallback((patch: Partial<StudioWork>) => {
    const current = workRef.current;
    if (!current) return Promise.reject(new Error('Loyiha tanlanmagan.'));
    const next = { ...current, ...patch, updatedAt: Math.max(Date.now(),current.updatedAt+1) };
    workRef.current = next;
    setWork(next);
    // Serial writes avoid an earlier slow save overwriting a newer Flow result.
    const write = writes.current.catch(() => {}).then(async () => {
      if (cloudWorks.current.has(next.id)) { await saveCloudStudioWork(next); return; }
      if (volatileWork.current === next.id) return;
      try { await saveStudioWork(next); }
      catch (reason) {
        if (reason instanceof DOMException && reason.name === 'QuotaExceededError' && isHistoryNiche(next.niche) && window.confirm('Brauzer xotirasi to‘lgan. Joriy loyiha va media shaxsiy Google hisobingizga bog‘langan shifrlangan bulut xotirasiga saqlansinmi?')) {
          await saveCloudStudioWork(next);cloudWorks.current.add(next.id);setCloudId(next.id);return;
        }
        if (reason instanceof DOMException && reason.name === 'QuotaExceededError' && isHistoryNiche(next.niche) && window.confirm('Brauzer xotirasi to‘lgan. Shu ishni vaqtinchalik sessiyada davom ettirasizmi? Keyingi ovoz, rasm va video fayllari saqlanmaydi; sahifani yopmang yoki yangilamang, yakunda videoni darhol yuklab oling. Oldingi saqlangan ishlar o‘chirilmaydi.')) {
          volatileWork.current = next.id; setVolatileId(next.id); return;
        }
        throw reason;
      }
    });
    writes.current = write;
    void write.then(() => setStorageError('')).catch((reason: unknown) => setStorageError('Brauzer xotirasiga saqlab bo‘lmadi' + (reason instanceof DOMException ? ' (' + reason.name + ')' : '') + '. Muhim rasmlar va ovozni yuklab oling; yangi Flow ishini boshlamang.'));
    return write;
  }, []);

  useEffect(() => {
    let alive = true;
    void audioApi.getLanguages().then((data) => { if (alive) setLanguages(data); });
    void (async () => {
      try {
        const list = await refreshList();
        if (!alive) return;
        const requested = new URLSearchParams(window.location.search).get('work');
        const workId = resolveStudioWorkId(list, requested);
        if (workId) {
          const last = await loadAny(workId);
          if (alive && last) { workRef.current = last; setWork(last); }
        }
      } catch (e) { if (alive) setStorageError(e instanceof Error && e.message.includes('O‘tkazilgan ish') ? e.message : 'Brauzer xotirasi ochilmadi. Loyiha xavfsiz saqlanmaguncha ishni boshlamang.'); }
    })();
    return () => { alive = false; };
  }, []);

  const makeWork = async (copyExisting = false) => {
    if (busy || matching || operation.current) return;
    if (copyExisting && !pipeline.script) { setError('Avval mavjud ssenariyni oching.'); return; }
    setError(''); setResearchPreview([]); setTimeline(null); setPreviewPosition(null); setVideoOutdated(false); mp4.reset();
    const base = newStudioWork(crypto.randomUUID(), defaultVoice, defaultFlowStyleForNiche('entire_history'));
    const importedPart = pipeline.voiceover?.parts[0];
    const importedLanguage = importedPart?.language;
    const importedVoice: VoiceSettings = importedPart ? { ...defaultVoice, voice: importedPart.voice, language: importedLanguage === 'en' || importedLanguage === 'uz' || importedLanguage === 'ru' || importedLanguage === 'es' ? importedLanguage : defaultVoice.language } : defaultVoice;
    const next: StudioWork = copyExisting ? {
      ...base, voice: importedVoice, research: pipeline.research ?? undefined, analysis: pipeline.analysis ?? undefined,
      ideas: pipeline.ideas ?? undefined, idea: pipeline.selectedIdea ?? undefined,
      script: pipeline.script ?? undefined, voiceover: pipeline.voiceover ?? undefined,
      audioParts: pipeline.voiceover?.parts ?? [], image: pipeline.image ?? undefined,
      thumbnail: pipeline.thumbnail ?? undefined,
      flowStarted: Boolean(pipeline.image),
    } : base;
    try {
      await writes.current.catch(() => {});
      try { await saveStudioWork(next); }
      catch (e) {
        if(!(e instanceof DOMException && e.name==='QuotaExceededError')||!window.confirm('Brauzer xotirasi to‘lgan. Yangi ishni shifrlangan bulut xotirasiga saqlaysizmi?'))throw e;
        await saveCloudStudioWork(next,setProgress);cloudWorks.current.add(next.id);setCloudId(next.id);
      }
      if(!cloudWorks.current.has(next.id))setCloudId(null);
      workRef.current = next; setWork(next); await refreshList();
      setStorageError('');
    } catch { setStorageError('Yangi loyiha saqlanmadi. Brauzer xotirasini tekshiring.'); }
  };

  const createHistoryExportSample = async () => {
    if (busy || matching || operation.current) return;
    if (!window.confirm('Ipak yo‘li sinov loyihasi yaratiladi: tayyor asl illustratsiyalar, yangi Piper ovozi, shifrlangan bulut nusxasi va MP4. Pullik Flow ishlatilmaydi. Mavjud ish o‘zgarmaydi. Davom etilsinmi?')) return;
    operation.current=true;setBusy('history-sample');setError('');setStorageError('');
    try {
      await writes.current.catch(()=>{});
      const current=workRef.current;
      const resuming=current?.script?.title===HISTORY_SAMPLE_TITLE&&!current.voiceover&&cloudWorks.current.has(current.id);
      const script=resuming ? current!.script! : historySampleScript();
      const next:StudioWork=resuming?current!:{...newStudioWork(crypto.randomUUID(),{...defaultVoice,language:'en',voice:PIPER_VOICE},defaultFlowStyleForNiche('entire_history')),script,durationMinutes:1,wordSync:false};
      if(!resuming) {
        setProgress('Namuna bulutga saqlanmoqda…');await saveCloudStudioWork(next,setProgress);
        cloudWorks.current.add(next.id);setCloudId(next.id);workRef.current=next;setWork(next);setTimeline(null);setPreviewPosition(null);setVideoOutdated(false);mp4.reset();writes.current=Promise.resolve();
        window.history.replaceState(null,'',window.location.pathname+'?work='+encodeURIComponent(next.id));
      }
      const voiceover=await generatePiperVoiceover(script,next.voice,{
        resumeParts:next.audioParts,
        onPart:part=>update({audioParts:[...(workRef.current?.audioParts??[]).filter(p=>p.part!==part.part),part]}),
        onProgress:(done,total)=>setProgress('Piper ovozi: '+done+'/'+total),
        onStatus:setProgress,
      });
      const measured=await scriptWithMeasuredAudio(script,voiceover,audioFileUrl,measureAudioDuration);
      const {prompts,image}=historySampleImages(script);
      await update({voiceover,audioParts:voiceover.parts,prompts,image,measuredVoiceSeconds:measured.structure.reduce((sum,p)=>sum+(p.durationSeconds??0),0)});
      await refreshList();setProgress('Namuna tayyor. «Videoni yig‘ish» tugmasini bosing.');
    } catch(e) {setError(e instanceof Error?e.message:'Namuna yaratilmagan.');}
    finally{operation.current=false;setBusy('');}
  };

  const createLongHistoryFilm = async () => {
    if(busy||matching||operation.current)return;
    if(!window.confirm('Yangi uzun Ipak yo‘li hujjatli filmi avtomatik: tayyor asl illustratsiyalar, yangi Piper ovozi, jonli xarita, kesilgan personajlar, MP4 va shaxsiy bulut nusxasi. Pullik Flow ishlatilmaydi. Davom etilsinmi?'))return;
    operation.current=true;setBusy('history-long');setError('');setStorageError('');
    try{
      await writes.current.catch(()=>{});
      const current=workRef.current;
      const resuming=current?.script?.title===HISTORY_LONG_TITLE&&cloudWorks.current.has(current.id);
      const script=resuming?current!.script!:historyLongScript();
      const next:StudioWork=resuming?current!:{...newStudioWork(crypto.randomUUID(),{...defaultVoice,language:'en',voice:PIPER_VOICE},defaultFlowStyleForNiche('entire_history')),script,durationMinutes:5,wordSync:false};
      if(!resuming){
        const {prompts,image}=await historyLongImages(script);
        const full={...next,prompts,image};
        setProgress('Film ssenariysi va 40 kadr bulutga saqlanmoqda…');await saveCloudStudioWork(full,setProgress);
        cloudWorks.current.add(full.id);setCloudId(full.id);workRef.current=full;setWork(full);setTimeline(null);setPreviewPosition(null);setVideoOutdated(false);mp4.reset();writes.current=Promise.resolve();
        window.history.replaceState(null,'',window.location.pathname+'?work='+encodeURIComponent(full.id));
      }
      let voiceover=workRef.current?.voiceover;
      if(!voiceover){
        voiceover=await generatePiperVoiceover(script,next.voice,{
          resumeParts:workRef.current?.audioParts,
          onPart:part=>update({audioParts:[...(workRef.current?.audioParts??[]).filter(p=>p.part!==part.part),part]}),
          onProgress:(done,total)=>setProgress('Film Piper ovozi: '+done+'/'+total),onStatus:setProgress
        });
        const measured=await scriptWithMeasuredAudio(script,voiceover,audioFileUrl,measureAudioDuration);
        await update({voiceover,audioParts:voiceover.parts,measuredVoiceSeconds:measured.structure.reduce((sum,p)=>sum+(p.durationSeconds??0),0)});
      }
      await refreshList();
      setBusy('export'); if(!workRef.current)throw new Error('Film topilmadi.');
      await renderTimeline(workRef.current,'export');
    }catch(e){setError(e instanceof Error?e.message:'Uzun film yaratilmagan.');}
    finally{operation.current=false;setBusy('');}
  };

  const testPiper = async () => {
    if (busy || matching || operation.current) return;
    operation.current = true; setBusy('piper-sample'); setError(''); setPiperSample('');
    try { setPiperSample(await generatePiperSample(setProgress)); setProgress('Ovoz namunasi tayyor.'); }
    catch (e) { setProgress(''); setError(e instanceof Error ? e.message : 'Piper namunasi yaratilmadi.'); }
    finally { operation.current = false; setBusy(''); }
  };

  const copyForStickman = async () => {
    const current = workRef.current;
    if (!current || busy || matching || operation.current || storageError) return;
    if (mp4.url && !window.confirm('Hozirgi MP4 faqat ushbu oynada vaqtincha turibdi. Yangi ishga o‘tsangiz, bu havola yo‘qoladi. Videoni yuklab oldingizmi va davom etasizmi?')) return;
    if (!window.confirm('Yangi alohida ish yaratiladi: ssenariy, ovoz va kadr rejasi ko‘chiriladi, eski rasmlar asl ishda qoladi. Yangi stickman rasmlar faqat keyin Flow tugmasini o‘zingiz bosganingizda yaratiladi va Flow limiti yoki krediti sarflanishi mumkin. Davom etilsinmi?')) return;
    operation.current = true; setBusy('stickman-copy'); setError('');
    try {
      const copy = studioWorkForStickmanImages(current, crypto.randomUUID());
      await writes.current;
      await saveStudioWork(copy);
      workRef.current = copy; setWork(copy);
      window.history.replaceState(null, '', `${window.location.pathname}?work=${encodeURIComponent(copy.id)}`);
      setResearchPreview([]); setTimeline(null); setPreviewPosition(null); setVideoOutdated(false); mp4.reset();
      await refreshList(); setProgress('Yangi alohida stickman ishi tayyor. Flow hali ishga tushirilmagan; eski ish va rasmlar saqlangan.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Yangi ish saqlanmadi; eski ish saqlangan.'); }
    finally { operation.current = false; setBusy(''); }
  };

  const copyForNewVoice = async () => {
    const current = workRef.current;
    if (!current?.script || busy || matching || operation.current || storageError) return;
    if (!window.confirm('Ssenariy va tadqiqot bilan yangi ish yaratiladi. Ovoz noldan tayyorlanadi; eski ish va uning barcha ovozlari o‘zgarmaydi. Davom etilsinmi?')) return;
    operation.current = true;
    setBusy('voice-copy'); setError('');
    try {
      await writes.current.catch(() => {});
      const copy = studioWorkForNewVoice(current, crypto.randomUUID());
      await saveStudioWork(copy);
      workRef.current = copy; setWork(copy);
      window.history.replaceState(null, '', `${window.location.pathname}?work=${encodeURIComponent(copy.id)}`);
      setResearchPreview([]); setTimeline(null); setPreviewPosition(null); setVideoOutdated(false); mp4.reset();
      await refreshList(); setProgress('Yangi ish yaratildi. Ovoz hali yaratilmagan; eski ishingiz saqlandi.');
    } catch { setError('Yangi ish saqlanmadi. Eski ish o‘zgarmadi.'); }
    finally { operation.current = false; setBusy(''); }
  };

  const copyForNewScript = async () => {
    const current = workRef.current;
    if (!current?.script || !current.idea || !current.research || !current.analysis || busy || matching || operation.current || storageError) return;
    if (!window.confirm('Tanlangan mavzu va tadqiqot bilan yangi ish yaratiladi. Eski ssenariy, ovoz va rasmlar avvalgi ishda saqlanadi. Davom etilsinmi?')) return;
    operation.current = true;
    setBusy('script-copy'); setError('');
    try {
      await writes.current.catch(() => {});
      const copy = studioWorkForNewScript(current, crypto.randomUUID());
      await saveStudioWork(copy);
      workRef.current = copy; setWork(copy);
      window.history.replaceState(null, '', `${window.location.pathname}?work=${encodeURIComponent(copy.id)}`);
      setResearchPreview([]); setTimeline(null); setPreviewPosition(null); setVideoOutdated(false); mp4.reset();
      await refreshList(); setProgress('Yangi ish yaratildi. Ssenariyni yarating; eski ish saqlandi.');
    } catch { setError('Yangi ish saqlanmadi. Eski ish o‘zgarmadi.'); }
    finally { operation.current = false; setBusy(''); }
  };

  const switchWork = async (id: string) => {
    if (busy || matching || operation.current) return;
    try {
      await writes.current.catch(() => {});
      const next = await loadAny(id);
      if (next) { workRef.current = next; setWork(next); setResearchPreview([]); setTimeline(null); setPreviewPosition(null); setVideoOutdated(false); mp4.reset(); setError(''); }
    } catch { setStorageError('Loyihani ochib bo‘lmadi.'); }
  };

  const startManualTitle = async (title: string) => {
    const current = workRef.current;
    if (!current || busy || matching || operation.current || storageError) throw new Error('Avval joriy ish tugashini kuting.');
    operation.current = true; setBusy('manual-title'); setError('');
    try {
      await writes.current.catch(() => {});
      const next = { ...manualTitleWork(crypto.randomUUID(), current.voice, current.style, current.niche, title), durationMinutes: current.durationMinutes, secondsPerShot: current.secondsPerShot };
      if (!await restoreStudioWorkIfMissing(next)) throw new Error('Yangi ish saqlanmadi; mavjud ish almashtirilmadi.');
      workRef.current = next; setWork(next);
      window.history.replaceState(null, '', `${window.location.pathname}?work=${encodeURIComponent(next.id)}`);
      setResearchPreview([]); setTimeline(null); setPreviewPosition(null); setVideoOutdated(false); mp4.reset();
      await refreshList(); setProgress('Sarlavha saqlandi. AI ssenariysini yaratishni boshlashingiz mumkin.');
    } finally { operation.current = false; setBusy(''); }
  };

  const researchAndIdeas = async () => {
    if (!workRef.current || busy || matching || operation.current || storageError) return;
    const notice = workRef.current.research
      ? 'Saqlangan tadqiqot sayt AI xizmatiga yuboriladi. Davom etilsinmi?'
      : 'YouTube qidiruvi va AI tahlili boshlanadi. Davom etilsinmi?';
    const sourceNotice = workRef.current.research ? 'Avval saqlangan tadqiqot ishlatiladi. ' : researchProvider === 'shared' ? 'YouTube tadqiqotida saytning umumiy kvotasi sarflanadi. ' : researchProvider === 'composio' ? 'YouTube tadqiqoti Composio orqali bajariladi; hisob kvotasi yoki xarajat bo‘lishi mumkin. ' : researchProvider === 'google' ? 'YouTube tadqiqotida Google hisobi kvotasi ishlatiladi. ' : 'Ochiq YouTube videolari qidiriladi. ';
    const localNotice = sourceNotice + 'AI tahlili va g‘oya brauzerda bajariladi; model internetdan yuklanadi. 8 tagacha video nomi va topilgan maqola parchalari ishlatiladi; transkript va rasmlar ko‘rilmaydi. Jarayon sekin bo‘lishi mumkin. Ssenariy va boshqa bosqichlar alohida AI xizmatini talab qiladi. Davom etilsinmi?';
    const articleNotice = workRef.current.niche === 'vault_verse' && !workRef.current.ideas ? 'Video sarlavhalari Wikinews va Wikipedia qidiruviga, topilgan mavzu alohida YouTube qidiruviga yuboriladi. Server AI rejimida video nomlari va tahlil tanlangan AI xizmatiga yuboriladi; standart rejimda Groq, sozlangan boshqa xizmat yoki Pollinations zaxira bo‘lishi mumkin. Maqolalar bo‘lsa qo‘shimcha kontekst sifatida qidiriladi. ' : '';
    if (!window.confirm(articleNotice + (aiMode === 'local' ? localNotice : notice))) return;
    operation.current = true;
    setBusy('research'); setError('');
    let stage = 'Nisha qidiruvi';
    try {
      let current = workRef.current;
      let research = current.research;
      if (!research) {
        setProgress('Tanlangan nisha MCP orqali YouTube’da tadqiq qilinmoqda…');
        setResearchPreview([]);
        const market = await getCompetitorResearch(current.niche, researchDays, undefined, researchProvider, update => { setProgress(`Kanallar qidirilmoqda: ${update.completed}/${update.total}`); setResearchPreview(previous => Array.from(new Map([...previous,...update.videos].map(v=>[v.videoId,v])).values()).slice(0,50)); });
        setResearchPreview(market.research.videos ?? []);
        research = market.research;
        await update({ research, researchProvider: 'mcp-niche', marketEvidence: { days: market.days, publishedAfter: market.publishedAfter, publishedBefore: market.publishedBefore, channelCount: market.channels.length, averageChannelViews: market.averageChannelViews } });
      }
      current = workRef.current!;
      let analysis = current.analysis;
      if (!analysis) {
        stage = 'AI tahlili';
        setProgress('Tadqiqot tahlil qilinmoqda…');
        analysis = await aiApi.analyze(compactResearch(research));
        await update({ analysis });
      }
      current = workRef.current!;
      if (!current.ideas) {
        stage = 'G‘oya yaratish';
        setProgress('G‘oyalar yaratilmoqda…');
        if (current.niche === 'vault_verse') {
          setProgress('Raqobatchi videosining mavzusidan bitta g‘oya tayyorlanmoqda…');
          const selected = await createCompetitorIdea(research, analysis.analysis, aiMode, setProgress);
          setProgress('Tanlangan mavzu uchun maqolalar qo‘shimcha qidirilmoqda…');
          const articles = await optionalCompetitorArticles(research,selected,findSourcedCandidates);
          research = attachCompetitorResearch(research,selected,articles);
          // Save the idea and its exact reference before the separate YouTube search.
          await update({ research, ideas:selected.ideas });
          const query = selected.video.title.slice(0,120);
          setProgress('Mavzu uchun alohida YouTube qidiruvi…');
          try {
            const videos = matchingTopicVideos(query, await validateTopicVideos(query, researchDays, 'any', undefined, researchProvider));
            await update({ topicSearch: { query, videos } });
          } catch (error) {
            await update({ topicSearch: { query, videos: [], error: error instanceof Error ? error.message.slice(0,200) : 'YouTube qidiruvi bajarilmadi.' } });
          }
        } else {
          const ideas = await videoIdeasApi.generate(compactResearch(research), analysis.analysis);
          await update({ ideas });
        }
      }
      await refreshList(); setProgress('G‘oyalardan birini tanlang.');
    } catch (e) { setProgress(''); setError(`${stage}: ${e instanceof Error ? e.message : 'Bosqich tugamadi.'} Avval saqlangan ma’lumotlar o‘chirilmaydi; shu ishni davom ettirishingiz mumkin.`); }
    finally { operation.current = false; setBusy(''); }
  };

  const saveHistoryNarration = async () => {
    const current = workRef.current;
    if (!current?.idea || !isHistoryNiche(current.niche) || historyEdit?.workId !== current.id || busy || matching || operation.current || storageError) return;
    if (current.voiceover || current.audioParts.length || current.prompts || current.image || current.media.length || current.flowStarted) {
      setError('Bu ishda ovoz yoki rasmlar bor. Ularni saqlash uchun yangi ssenariy ishi yarating.');
      return;
    }
    operation.current = true; setBusy('manual-history'); setError('');
    try {
      const script = historyScriptFromNarration(current.idea.title, historyEdit.text);
      await update({ script, scriptDraft: undefined, voiceReviewSignature: undefined });
      setHistoryEdit(null); await refreshList();
      setProgress('Qo‘lda tahrirlangan ssenariy saqlandi. Faktlarni tekshirib, ovoz yaratishga o‘ting.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Ssenariy saqlanmadi.'); }
    finally { operation.current = false; setBusy(''); }
  };

  const prepare = async (selected?: VideoIdea) => {
    if (!workRef.current || busy || matching || operation.current || storageError) return;
    if (!workRef.current.script && !window.confirm((workRef.current.niche === 'vault_verse' ? 'Tanlangan sarlavha Wikipedia’ga qidiruv uchun yuboriladi; topilgan maqola parchalari va ' : '') + (workRef.current.ideaOrigin === 'manual' ? 'O‘zingiz kiritgan sarlavha va qo‘shimcha qaydlar tashqi AI xizmatiga yuboriladi. Bu ish uchun YouTube tahlili bajarilmagan; AI faktlarini tekshirish kerak. ' : 'G‘oya, tadqiqot va kiritilgan qaydlar tashqi AI xizmatiga yuboriladi. ') + 'Uzun ssenariy uchun bir nechta so‘rov yuborilishi, limit yoki xarajat bo‘lishi mumkin. Davom etilsinmi?')) return;
    operation.current = true;
    setBusy('prepare'); setError('');
    let stage = 'G‘oyani saqlash';
    try {
      let current = workRef.current;
      if (selected && !current.idea) { await update({ idea: selected }); current = workRef.current!; }
      if (!current.script) {
        if (!current.idea || !current.research || !current.analysis) throw new Error('G‘oya va tadqiqot kerak.');
        const sourceIdeaMatches = current.niche === 'vault_verse' && sourceMatchesIdea(current.research.wikinews, current.idea);
        const savedWikiMatchesIdea = current.scriptWikipedia?.query === current.idea.title.trim().slice(0, 200)
          || (sourceIdeaMatches && !!current.scriptWikipedia && JSON.stringify(current.scriptWikipedia) === JSON.stringify(current.research.wikipedia));
        let wikipedia = current.niche === 'vault_verse' && savedWikiMatchesIdea ? current.scriptWikipedia : undefined;
        if (!wikipedia && !current.scriptDraft?.sections.length && sourceIdeaMatches && current.research.wikipedia?.articles.length) {
          wikipedia = current.research.wikipedia;
          await update({ scriptWikipedia: wikipedia });
          current = workRef.current!;
        }
        // Once a draft has started, keep the same source snapshot (including no
        // snapshot) so previously accepted sections and their signature remain valid.
        if (current.niche === 'vault_verse' && !wikipedia && !current.scriptDraft?.sections.length) {
          stage = 'Wikipedia qidiruvi';
          setProgress('Tanlangan mavzu uchun Wikipedia qo‘shimcha qidirilmoqda…');
          wikipedia = await optionalScriptWikipedia(current.idea!.title);
          if (wikipedia) {
            await update({ scriptWikipedia: wikipedia });
            current = workRef.current!;
          }
        }
        stage = 'Ssenariy yaratish';
        setProgress('Ssenariy yaratilmoqda…');
        const material = current.niche === 'vault_verse' ? vaultSourceMaterial(current.vaultSources ?? '', current.vaultEvidence ?? '') : undefined;
        // Never attach an old article snapshot to a different selected idea.
        const { wikinews: priorNews, wikipedia: _priorWiki, ...researchWithoutSources } = current.research!;
        const sourceResearch = current.niche !== 'vault_verse' ? current.research! : sourceIdeaMatches && priorNews ? { ...researchWithoutSources, wikinews: priorNews } : researchWithoutSources;
        const baseResearch = material ? { ...sourceResearch, niche: '2D Animation', vaultDirection: { thesis: (current.vaultThesis ?? '').trim().slice(0,500), ...material } } : sourceResearch;
        const scriptResearch = compactResearch(wikipedia ? { ...baseResearch, wikipedia } : baseResearch);
        const signature = JSON.stringify({ idea: current.idea, research: scriptResearch, analysis: current.analysis!.analysis, minutes: current.durationMinutes, language: current.voice.language });
        const draft = current.scriptDraft;
        if (draft && draft.signature !== signature) throw new Error('Sozlamalar o‘zgargan. Avvalgi qisman ssenariy saqlanadi; yangi sozlamalar uchun yangi ish yarating.');
        if (draft && !window.confirm(`${draft.sections.length} ta ssenariy qismi saqlangan. Qolgan qismlarni davom ettirasizmi? Oxirgi tugallanmagan so‘rov xizmatda bajarilgan bo‘lishi mumkin; hisob va xarajatni tekshiring.`)) return;
        const { script } = await scriptApi.generate(current.idea!, scriptResearch, current.analysis!.analysis, current.durationMinutes, current.voice.language, {
          resumeSections: draft?.signature === signature ? draft.sections : undefined,
          onSection: sections => update({ scriptDraft: { signature, sections } }),
          onProgress: (done, total) => setProgress(`Ssenariy yaratilmoqda: ${done}/${total} qism tayyor…`),
          onQualityRetry: issues => window.confirm(`AI qaytargan matn ovoz uchun yaroqsiz: ${issues.join(' ')}\n\nFaqat shu qismni yana bir marta yozdirilsinmi? Yana bitta AI so‘rovi yuboriladi va xarajat yoki limit bo‘lishi mumkin. Avval saqlangan qismlar o‘zgarmaydi.`),
        });
        await update({ script, scriptDraft: undefined, voiceReviewSignature: undefined }); current = workRef.current!;
        if (isHistoryNiche(current.niche)) {
          const issues = historyNarrationIssues(script.structure.map(narrationOf).join('\n\n'));
          if (issues.length) { setError(issues.join(' ') + ' Matnni quyida tahrirlang.'); await refreshList(); return; }
        }
        await refreshList();
        setProgress('Ssenariy saqlandi. Ovozdan oldin mavzu va davomiylikni tekshiring.');
        return;
      }
      if (!current.voiceover) {
        const script = current.script!;
        if (isHistoryNiche(current.niche)) {
          const issues = historyNarrationIssues(script.structure.map(narrationOf).join('\n\n'));
          if (issues.length) throw new Error(issues.join(' ') + ' Avval ssenariyni tahrirlang.');
        }
        if (current.voiceReviewSignature !== scriptSignature(script)) {
          const warnings = scriptReviewWarnings(current);
          if (!window.confirm(`Ssenariy mavzu va faktlarga mosligini o‘zingiz tekshirdingizmi? AI va kiritilgan manbalar avtomatik tasdiqlanmagan.${warnings.length ? `\n\nOgohlantirishlar:\n${warnings.join('\n')}` : ''}\n\nTasdiqlasangiz, ovoz yaratish boshlanadi.`)) return;
          await update({ voiceReviewSignature: scriptSignature(script) }); current = workRef.current!;
        }
        stage = 'Ovoz yaratish';
        const onPart = (part: VoiceoverPart) => {
          const saved = workRef.current?.audioParts ?? [];
          return update({ audioParts: [...saved.filter((p) => p.part !== part.part), part] });
        };
        let voiceover;
        if (current.voice.voice === PIPER_VOICE) {
          voiceover = await generatePiperVoiceover(script, current.voice, {
            resumeParts: current.audioParts, onPart,
            onProgress: (done, total) => setProgress(`Piper ovozi: ${done}/${total} qism`),
            onStatus: msg => setProgress(msg),
          });
        } else {
          const voiceId = toAiStudioVoiceId(current.voice.voice);
          if (current.audioParts.some(p => p.engine !== 'google-ai-studio' || p.voice !== voiceId || p.language !== current.voice.language || !p.audioUrl || !script.structure.some(item => item.part === p.part && narrationOf(item) === p.text))) throw new Error('Avvalgi ovoz yoki matn joriy sozlamalarga mos emas. Ovozlarni aralashtirmaslik uchun yangi ish yarating.');
          setProgress('Google AI Studio ochilmoqda (Chrome kengaytmasi)…');
          await pingExtension(2500);
          if (!aiStudioBridgeReady()) throw new Error(aiStudioBridgeMessage());
          const voice = { ...current.voice, voice: toAiStudioVoiceId(current.voice.voice) };
          voiceover = await audioApi.generateVoiceover(script, voice, (done, total) => setProgress(`Google AI Studio ovozi: ${done}/${total} qism`), {
            resumeParts: current.audioParts, style: geminiStyleForNiche(current.niche),
            onStatus: msg => { if (msg) setProgress(msg); }, onPart,
          });
        }
        await update({ voiceover, audioParts: voiceover.parts }); current = workRef.current!;
      }
      if (!current.prompts && !current.image) {
        if (!current.research || !current.analysis) throw new Error('Kadr promptlari uchun tadqiqot va tahlil kerak.');
        stage = 'Kadr rejasini tayyorlash';
        setProgress('Ovoz davomiyligi va kadrlar hisoblanmoqda…');
        const measured = await scriptWithMeasuredAudio(current.script!, current.voiceover!, audioFileUrl, measureAudioDuration);
        await update({ measuredVoiceSeconds: measured.structure.reduce((sum, p) => sum + (p.durationSeconds ?? 0), 0) });
        let items: FlowItem[];
        if (isHistoryNiche(current.niche)) {
          items = historyFlowItems(measured);
          if (!items.length || items.length > 200) throw new Error('Tarix montaj rejasi bo‘sh yoki 200 tadan ko‘p.');
        } else if (current.niche === 'vault_verse') {
          items = vaultFlowItems(measured);
        } else {
          const planned = measured.structure.reduce((sum, p) => sum + Math.min(24, Math.max(2, Math.ceil((p.durationSeconds ?? 0) / current.secondsPerShot))), 0);
          if (planned > 200) throw new Error(`Taxminan ${planned} kadr chiqadi. Birlashtirish 200 tagacha rasmni qo‘llaydi. Kadr oralig‘ini oshiring va davom eting.`);
          const { prompts } = await imageApi.getPrompts(measured, current.research, current.analysis.analysis, undefined, current.secondsPerShot);
          if (!prompts.length || prompts.length > 200) throw new Error('Kadr rejasi bo‘sh yoki 200 tadan ko‘p. Rasm yaratilmagan.');
          items = prompts.map((p, i) => ({ id: `${p.partNumber}-${p.shotIndex}`, prompt: `#${String(i + 1).padStart(2, '0')} ${cleanSceneDescription(p.prompt) || p.prompt}`, mode: 'image', ...(p.beatText ? { beatText: p.beatText } : {}) }));
        }
        if (new Set(items.map((x) => x.id)).size !== items.length) throw new Error('Kadr rejasida takrorlangan raqam bor.');
        await update({ prompts: items });
      }
      await refreshList(); setProgress('Ssenariy va ovoz tayyor. Flow yuborishni tasdiqlashingiz kutilmoqda.');
    } catch (e) { setProgress(''); setError(`${stage}: ${e instanceof Error ? e.message : 'Bosqich tugamadi.'} Avval saqlangan ish o‘chirilmaydi.`); }
    finally { operation.current = false; setBusy(''); }
  };

  const runThumbnailTask = async (kind: string, task: (progress: (message: string) => void) => Promise<void>) => {
    if (!workRef.current || busy || matching || operation.current || storageError) throw new Error('Avval joriy ish tugashini kuting va xotirani tekshiring.');
    operation.current = true; setBusy(kind); setError(''); setProgress(kind === 'coded-horror' ? 'Kodli animatsiya tayyorlanmoqda…' : 'Miniatyura tayyorlanmoqda…');
    try { await task(setProgress); setProgress(kind === 'coded-horror' ? 'Kodli animatsiya ishi tayyor.' : 'Miniatyura bo‘limi tayyor.'); }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) { setProgress(''); setError(e instanceof Error ? e.message : 'Ish tugamadi.'); } else setProgress('Ish to‘xtatildi.'); throw e; }
    finally { operation.current = false; setBusy(''); }
  };

  const startFlow = async () => {
    const initial = workRef.current;
    if (!initial?.prompts?.length || !initial.script || initial.flowStarted || busy || matching || operation.current || storageError) return;
    if (!canStartImageFlow(initial.visualMode, initial.prompts)) { setError('Bu rejim uchun avtomatik Flow yuborish hozircha tayyor emas. Boshqa rejim avtomatik tanlanmadi.'); return; }
    if (initial.media.length) { setError('Saqlangan kadrlar bor. Ular almashtirilmasligi uchun yangi Flow ishi boshlanmadi.'); return; }
    if (!confirmHorrorImageFlow(initial.niche, message => window.confirm(message))) return;
    operation.current = true;
    setBusy('flow'); setError('');
    try {
      setProgress('Flow ulanishi tekshirilmoqda…');
      if (!await pingExtension(2000)) throw new Error('Flow Bridge topilmadi. Kengaytmani yoqing va Flow oynasiga kiring.');
      const outdated = outdatedChromeBridge();
      if (outdated) throw new Error(outdatedBridgeMessage(outdated));
      // Durable marker precedes START, so reload or disconnect never repeats a paid submission.
      await update({ flowStarted: true });
      const items = initial.prompts;
      const masterPrompt = buildFlowMasterTemplate(items, { header: flowHeaderForTitle(initial.script.title), style: upgradeLegacyFlowStyle(initial.style) });
      const { promise } = runFlow(items, {
        masterPrompt,
        onProgress: (p) => setProgress(p.message || `Rasmlar ${p.current}/${p.total}`),
        onMedia: (media: FlowMedia) => {
          const current = workRef.current;
          if (!current || current.id !== initial.id) return;
          if (current.media.some((item) => item.id === media.id) || !items.some((item) => item.id === media.id) || media.isVideo) return;
          const all = [...current.media, media];
          // Only store raw partial media while running; do not duplicate the bytes in IndexedDB.
          void update({ media: all }).catch(() => {});
        },
      });
      const result = await promise;
      await writes.current;
      if (result.cancelled || result.errors.length || workRef.current?.media.length !== items.length || items.some((item) => !workRef.current?.media.some((m) => m.id === item.id && m.base64 && !m.isVideo))) throw new Error('Flow to‘liq tugamadi. Mavjud rasmlar saqlandi; qayta yuborishdan oldin Flow oynasini tekshiring.');
      const received = workRef.current!.media;
      const image = buildFlowResults(items, new Map(received.map((m) => [m.id, m])), initial.script!);
      image.sourceKind = 'script'; image.scriptSignature = scriptSignature(initial.script!); image.complete = true;
      if (items.every((item) => visualRole(item.prompt))) { image.orderVerified = true; image.orderMethod = 'ai'; }
      await update({ image, media: [] });
      await refreshList(); setProgress('Rasmlar keldi. AI moslashtirish yoki qo‘lda tasdiqlashni tanlang.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Flow to‘xtadi.'); }
    finally { operation.current = false; setBusy(''); }
  };

  const importMissing = async (files: File[]) => {
    const current = workRef.current;
    if (!files?.length || !current?.prompts || !current.script || busy || matching || operation.current || storageError) return;
    const missing = current.prompts.filter((item) => !current.media.some((m) => m.id === item.id && m.base64));
    if (files.length > missing.length || Array.from(files).some((file) => !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type))) { setError(`Faqat PNG, JPEG, WebP yoki GIF tanlang; ko‘pi bilan ${missing.length} ta.`); return; }
    if (!window.confirm(`${files.length} ta rasm loyiha ichiga qo‘shiladi. Ular hali ovozga moslangan emas; tartibni keyin AI bilan tekshiring. Davom etilsinmi?`)) return;
    operation.current = true; setBusy('import'); setError('');
    try {
      for (let i = 0; i < files.length; i++) {
        setProgress(`Rasmlar saqlanmoqda: ${i + 1}/${files.length}`);
        const file = files[i]!;
        const data = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Rasm o‘qilmadi.')); reader.onerror = () => reject(new Error('Rasm o‘qilmadi.')); reader.readAsDataURL(file); });
        const media = { id: missing[i]!.id, mimeType: file.type, base64: data, isVideo: false };
        await update({ media: [...workRef.current!.media, media] });
      }
      setProgress('Rasmlar saqlandi. Hammasi tayyor bo‘lsa, ularni tiklang va AI bilan moslang.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Rasmlarni saqlab bo‘lmadi.'); }
    finally { operation.current = false; setBusy(''); }
  };

  /** Old plans were not tied to narration beats; rebuild from the same script and voice. */
  const replanShots = async () => {
    const current = workRef.current;
    if (!current?.prompts || busy || matching || operation.current || storageError) return;
    const lost = current.image?.totalImages ?? current.media.length;
    if (!window.confirm(lost ? `Kadr rejasi ovoz matni bo‘yicha qayta tuziladi. Olingan ${lost} ta rasm bu ishdan olib tashlanadi (avval kerakli rasmlarni yuklab oling). Davom etilsinmi?` : 'Kadr rejasi ovoz matni bo‘yicha qayta tuziladi. Davom etilsinmi?')) return;
    setTimeline(null); setPreviewPosition(null);
    await update({ prompts: undefined, media: [], image: undefined, flowStarted: false, motionFrames: undefined, cinematicCards: undefined, style: upgradeLegacyFlowStyle(current.style) });
    setProgress('Kadr rejasi tozalandi. “Kadr rejasini tayyorlash” tugmasini bosing.');
  };

  const recoverImages = async () => {
    const current = workRef.current;
    if (!current?.prompts || !current.script || busy || matching || operation.current || storageError) return;
    if (current.prompts.some((item) => !current.media.some((m) => m.id === item.id && m.base64))) { setError('Barcha kadrlar saqlanmagan; Flow oynasidan mavjudlarini yuklab oling.'); return; }
    const image = buildFlowResults(current.prompts, new Map(current.media.map((m) => [m.id, m])), current.script);
    image.sourceKind = 'script'; image.scriptSignature = scriptSignature(current.script); image.complete = true;
    if (isHistoryNiche(current.niche) && current.prompts.every((item) => visualRole(item.prompt))) { image.orderVerified = true; image.orderMethod = 'manual'; }
    try { await update({ image, media: [] }); await refreshList(); setError(''); } catch { setError('Rasmlarni tiklab saqlab bo‘lmadi.'); }
  };

  const renderTimeline = async (current:StudioWork,mode:'preview'|'export')=>{
    if(!current.script || !current.voiceover || !current.image?.orderVerified)throw new Error('Ssenariy, ovoz yoki kadrlar tayyor emas.');
    try {
      setProgress('Ovoz va rasmlar vaqti tekshirilmoqda…');
      await writes.current;
      const language = current.voice.language;
      const result = await buildSynchronizedTimeline(current.script, current.voiceover, current.image, measureAudioDuration, audioFileUrl, imageFileUrl,
        current.wordSync === false ? undefined : (src) => transcribeWords(src, language), setProgress);
      const cues = automaticStudioCues(result.frames, current.soundEffects ?? []);
      const sfxTracks = planStudioSfx(result.frames, cues, studioSfxSources(cues.map(c => c.name)));
      const graded = applyBeatLabels(applyFilmLook(applyMotionClips(placeIntroClips(applyCinematicCards(applyDocumentaryMotion(result.frames, current.motionFrames ?? []), current.cinematicCards ?? []), current.introClips ?? []), current.motionClips ?? []), filmLookForNiche(current.niche, current.filmLook)));
      if (isHistoryNiche(current.niche)) setProgress('Arxiv portretlari qidirilmoqda…');
      const visualFrames = isHistoryNiche(current.niche) ? await prepareHistoricalMaps(applyCompetitorMontage(await prepareHistoryPortraits(await addArchivePortraits(graded), setProgress), current.script.title), setProgress) : graded;
      const filmFrames=current.script.title===HISTORY_LONG_TITLE?visualFrames.map((f,i)=>i===0||visualFrames[i-1]?.sceneNum!==f.sceneNum?{...f,chapterCard:{eyebrow:'THE SILK ROADS  •  '+String(f.sceneNum).padStart(2,'0'),title:longChapterName(f.sceneNum)??current.script!.title}}:f):visualFrames;
      const withMotion = { ...result, frames: applyStickFigures(filmFrames, retainedStudioFigures(current.stickFigures ?? [])), sfxTracks };
      setTimeline(withMotion);
      if (mode === 'preview') { setProgress('Oldindan ko‘rish tayyor.'); return; }
      const video = await mp4.start({ frames: withMotion.frames, audioTracks: withMotion.audio, sfxTracks: withMotion.sfxTracks, fps: current.niche === 'vault_verse' ? 25 : 24, width: current.niche === 'vault_verse' ? 1920 : 1280, height: current.niche === 'vault_verse' ? 1080 : 720, aspectRatio: '16:9', subtitles: false, title: current.script.title });
      if (video) {
        setVideoOutdated(false);
        if(cloudWorks.current.has(current.id)){
          setBusy('cloud-video');
          try{await saveCloudStudioVideo(current.id,current.updatedAt,video.blob,video.fileName,setProgress);setProgress('MP4 tayyor va bulutga saqlandi.');}
          catch(e){setProgress('MP4 tayyor. Bulutga saqlash muvaffaqiyatsiz; hozir yuklab oling.');setError(e instanceof Error?e.message:'Bulutga MP4 saqlanmadi.');}
        }else setProgress('Video tayyor. MP4 faylni yuklab oling.');
      } else setProgress('');
    } catch (e) { throw e; }
  };
  const prepareTimeline = async (mode: 'preview' | 'export') => {
    const current=workRef.current;
    if(!current?.script||!current.voiceover||!current.image?.orderVerified||busy||matching||operation.current||storageError)return;
    operation.current=true;setBusy(mode);setError('');
    try{await renderTimeline(current,mode);}
    catch(e){setError(e instanceof Error?e.message:'Video yig‘ilmadi.');}
    finally{operation.current=false;setBusy('');}
  };

  const changeMotion = (num: number, enabled: boolean) => {
    const current = workRef.current;
    if (!current || busy || matching || operation.current) return;
    const selected = current.motionFrames ?? [];
    setPreviewPosition(enabled ? num : null);
    setTimeline(null);
    if (mp4.url) setVideoOutdated(true);
    void update({ motionFrames: enabled ? [...new Set([...selected, num])].sort((a, b) => a - b) : selected.filter(n => n !== num) }).catch(() => {});
  };

  const changeFilmLook = (enabled: boolean) => {
    if (!workRef.current || busy || matching || operation.current || storageError) return;
    setTimeline(null);
    if (mp4.url) setVideoOutdated(true);
    void update({ filmLook: enabled }).catch(() => {});
  };

  const changeCards = (cards: CinematicCardSelection[]) => {
    if (!workRef.current || busy || matching || operation.current || storageError) return;
    setTimeline(null);
    if (mp4.url) setVideoOutdated(true);
    void update({ cinematicCards: cards }).catch(() => {});
  };

  const autoCards = async (provider: 'groq' | 'gemini', key: string, signal: AbortSignal, progressCallback: (done: number, total: number) => void): Promise<number> => {
    const current = workRef.current;
    if (!current?.image?.orderVerified || busy || matching || operation.current || storageError) throw new Error('Avval joriy ishni tugating va rasm tartibini tasdiqlang.');
    const slots = imageOrderSlots(current.image, current.script ?? null);
    if (!slots) throw new Error('Rasmlar tartibini tekshirib bo‘lmadi.');
    operation.current = true; setBusy('cards-auto');
    try {
      await writes.current;
      const suggestions = await suggestCinematicCards({ slots, provider, key, signal, onProgress: progressCallback });
      if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      const latest = workRef.current;
      if (!latest || latest.id !== current.id || latest.image !== current.image) throw new Error('Tahlil vaqtida ish o‘zgardi. Kartalar o‘zgartirilmadi.');
      const existing = latest.cinematicCards ?? [];
      const merged = mergeSuggestedCards(existing, suggestions);
      const added = merged.length - existing.length;
      if (added) {
        await update({ cinematicCards: merged });
        setTimeline(null); if (mp4.url) setVideoOutdated(true);
      }
      return added;
    } finally { operation.current = false; setBusy(''); }
  };

  const currentVoices = languages?.[work?.voice.language ?? 'en']?.voices ?? [];
  const imported = !!work?.script && !work?.research;
  const motionSlots = work?.image?.orderVerified ? imageOrderSlots(work.image, work.script ?? null) : null;
  const selectedMotion = work?.motionFrames ?? [];
  const sampleNum = previewPosition && selectedMotion.includes(previewPosition) ? previewPosition : selectedMotion[0];
  const filmOn = !!work && !!filmLookForNiche(work.niche, work.filmLook);
  const sampleSlot = sampleNum ? motionSlots?.[sampleNum - 1] : undefined;
  const partialImage = work && !work.image && work.script && work.prompts && work.media.length ? buildFlowResults(work.prompts, new Map(work.media.map((m) => [m.id, m])), work.script) : null;
  return <div className="mx-auto max-w-5xl space-y-6 pb-16">
    <ExperientialSettings/>
    <details className="rounded-2xl border border-white/10 bg-[#111118] p-4 text-sm text-gray-300"><summary className="cursor-pointer font-semibold text-white">YouTube marketing yo‘nalishi</summary><p className="mt-2">G‘oya va ssenariyda tomoshabinga aniq va’da, qiziqarli kirish va mazmunga mos davomiylik usullari qo‘llanadi. Natija AI va mavjud tadqiqot ma’lumotlariga bog‘liq; AI’dan CTR yoki auditoriya ko‘rsatkichlarini uydirmaslik so‘raladi; natijani tekshirish kerak.</p><p className="mt-2 text-amber-200">MCP serverining faqat o‘qish vositalari studiyaga ulandi. Ruxsatingiz bilan kanal statistikasi va analitika olinadi; kanalda o‘zgarish qilinmaydi.</p></details>
    <YouTubeMarketingMcp/>
    <header className="space-y-2"><p className="text-xs font-bold tracking-[0.2em] text-yellow-400">NURAUTO · YAGONA ISH JOYI</p><h1 className="text-2xl font-extrabold text-white sm:text-3xl">Bitta joyda video yarating</h1><p className="max-w-3xl text-sm text-gray-400">Nisha va davomiylikni tanlang. G‘oyani siz tanlaysiz; ssenariy, ovoz va kadr rejasi ketma-ket tayyorlanadi. Flow va AI uchun avval tasdiq so‘raladi.</p></header>
    <div className={`${section} flex flex-wrap items-end gap-3`}>
      <button type="button" className="btn btn-primary" disabled={!!busy || matching || volatileId === work?.id} onClick={() => void makeWork()}><FolderPlus size={16}/> Yangi ish</button>
      <button type="button" className="btn btn-secondary" disabled={!!busy || matching || !pipeline.script} onClick={() => void makeWork(true)}>Mavjud ishni olish</button>
      {works.length > 0 && <label className="min-w-48 flex-1 text-xs text-gray-300">Saqlangan ishlar<select aria-label="Saqlangan ishlar" className={field} disabled={!!busy || matching || volatileId === work?.id} value={work?.id ?? ''} onChange={(e) => void switchWork(e.target.value)}>{works.map((item) => <option key={item.id} value={item.id}>{researchNicheLabel(item.label)} · {item.images} rasm</option>)}</select></label>}
      <a href="#miniatyura" className="text-sm text-yellow-300 underline">Miniatyuraga o‘tish ↓</a><p className="w-full text-xs text-gray-400">Mavjud ishni olsangiz, ssenariy, ovoz, rasmlar va miniatyurasi nusxalanadi; avvalgi loyihalaringiz o‘chirilmaydi. Brauzer ma’lumotlari tozalansa saqlangan fayllar ham o‘chishi mumkin.</p>
    </div>
    <section className={`${section} space-y-2`}>
      <h2 className="text-base font-semibold text-white">Media va MP4 saqlash</h2>
      <p className="text-xs text-gray-300">Bulut rejimida rasm, ovoz va yakuniy MP4 shaxsiy hisobga bog‘lab shifrlanadi. Sahifani qayta ochganda tiklash mumkin. Brauzer eksporti baribir WebCodecs imkoniyatiga bog‘liq.</p>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={!!busy||matching} onClick={()=>void createLongHistoryFilm()}>Ipak yo‘li — uzun filmni avtomatik yaratish va MP4</button>
        <button className="btn btn-secondary" disabled={!!busy||matching} onClick={()=>void createHistoryExportSample()}>Ipak yo‘li — eksport sinovi</button>
        {work && cloudId!==work.id && <button className="btn btn-secondary" disabled={!!busy||matching} onClick={()=>void enableCloud()}>Loyiha va mediani bulutga saqlash</button>}
        {work && cloudId===work.id && <button className="btn btn-secondary" disabled={!!busy||matching} onClick={()=>void restoreCloudVideo()}>Bulutdagi MP4 ni qayta ochish</button>}
      </div>
      {work && cloudId===work.id && <p role="status" className="text-xs text-emerald-300">Shifrlangan bulut rejimi faol.</p>}
    </section>
    {volatileId === work?.id && <p role="alert" className="rounded-xl border border-amber-500/50 p-4 text-sm text-amber-200">Vaqtinchalik sessiya: keyingi o‘zgarishlar brauzer xotirasiga saqlanmaydi. Sahifani yangilamang, boshqa ishga o‘tmang; yakunda MP4 faylini darhol yuklab oling.</p>}
    {storageError && <p role="alert" className="rounded-xl border border-red-500/30 p-4 text-sm text-red-300">{storageError}</p>}
    {error && <p role="alert" className="rounded-xl border border-red-500/30 p-4 text-sm text-red-300">{error}</p>}
    {busy && <div role="status" className="flex items-center gap-3 rounded-xl border border-yellow-400/20 bg-yellow-400/5 p-4 text-sm text-yellow-100"><Loader2 size={17} className="animate-spin"/>{busy === 'export' ? `${mp4.state.message || progress} ${Math.round(mp4.state.progress * 100)}%` : progress}</div>}
    {!busy && progress && <p role="status" className="text-sm text-violet-200">{progress}</p>}
    {!work && <div className={`${section} text-sm text-gray-300`}>Boshlash uchun «Yangi ish»ni bosing yoki mavjud ssenariyingizni oling.</div>}
    {work && <>
      <section className={`${section} space-y-4`}><div><p className="text-xs font-bold text-yellow-400">01 · SOZLASH</p><h2 className="mt-1 text-lg font-bold text-white">Nisha, davomiylik va ovoz</h2></div>
        {(work.niche === 'horror' || work.niche === 'horror_espanol') && <Link href="/dashboard/horror" className="block rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm font-semibold text-red-200 hover:bg-red-500/20">Qo‘rqinchli hikoyalar uchun yangi 2D qo‘g‘irchoq studiyasi →</Link>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs text-gray-300">Nisha<select className={field} value={work.niche} disabled={!!busy || !!work.research || !!work.script} onChange={(e) => { const niche = e.target.value; void update({ niche, ...(niche === 'vault_verse' && work.durationMinutes === 5 ? { durationMinutes: 10 } : {}), ...(niche === 'vault_verse' && work.secondsPerShot === 3.5 ? { secondsPerShot: 7 } : {}), ...(isDefaultFlowStyle(work.style) && !work.prompts && !work.image && !work.flowStarted ? { style: defaultFlowStyleForNiche(niche) } : {}) }); }}>{niches.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
          <label className="text-xs text-gray-300">Maqsadli davomiylik (daqiqa)<input className={field} type="number" min="1" max="20" step="1" disabled={!!busy || !!work.script} value={work.durationMinutes} onChange={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= 20) void update({ durationMinutes: n }); }}/></label>
          <label className="text-xs text-gray-300">Ssenariy va ovoz tili<select className={field} disabled={!!busy || (!!work.script && !imported) || work.audioParts.length > 0} value={work.voice.language} onChange={(e) => { const language = e.target.value as AudioLanguageCode; void update({ voice: { ...work.voice, language, voice: language === 'en' && work.voice.voice === PIPER_VOICE ? PIPER_VOICE : toAiStudioVoiceId(work.voice.voice) } }); }}>{(['en','uz','ru','es'] as const).map((l) => <option key={l} value={l}>{languages?.[l]?.name ?? l.toUpperCase()}</option>)}</select></label>
          <label className="text-xs text-gray-300">Ovoz<select className={field} disabled={!!busy || work.audioParts.length > 0} value={work.voice.voice === PIPER_VOICE ? PIPER_VOICE : toAiStudioVoiceId(work.voice.voice)} onChange={(e) => void update({ voice: { ...work.voice, voice: e.target.value } })}><option value={PIPER_VOICE} disabled={work.voice.language !== 'en'}>Norman · Piper · inglizcha erkak (kalitsiz)</option><option value="gemini-Bodi">Bodi · Google AI Studio</option>{currentVoices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
        </div>
        {work.voice.voice === PIPER_VOICE && <div className="space-y-2 text-xs text-amber-200"><p>Piper inglizcha Norman ovozi brauzerda ishlaydi, API kaliti va Google AI Studio kerak emas. Birinchi yuklashda taxminan 63 MB model va qo‘shimcha fayllar yuklanadi; HTTPS, yetarli xotira va internet kerak. Keyingi ishlash tezligi qurilmaga bog‘liq. Brauzer xotirasi tozalansa ishlar va model o‘chishi mumkin.</p><button className="btn btn-secondary btn-sm" disabled={!!busy || matching} onClick={() => void testPiper()}>Piper ovozini sinash</button>{piperSample && <audio controls src={piperSample} className="max-w-full" />}</div>}
        {work.niche === 'vault_verse' && <div className="space-y-3 rounded-lg border border-yellow-400/20 bg-yellow-400/5 p-3 text-sm text-gray-300"><p className="font-semibold text-yellow-200">2D Animation · 2D hujjatli tarix</p><p className="text-xs"><Link className="text-yellow-300 underline" href="/dashboard/documentary2d">Kod bilan chizilgan 2D animatsiya tajribasini ochish</Link> — mavjud ishlar o‘zgarmaydi.</p><p className="text-xs">Odatda 8–12 daqiqa, 110–125 so‘z/daqiqa. Kadrlar rivoyat bo‘laklaridan rejalashtiriladi; so‘zlarning aniq vaqt belgilari hozircha olinmaydi. Eksport 1080p/25 fps (brauzer qo‘llab-quvvatlasa).</p>
          <label className="block text-xs">Asosiy tezis (ixtiyoriy)<input className={field} maxLength={500} value={work.vaultThesis ?? ''} disabled={!!busy || !!work.script} onChange={e=>void update({vaultThesis:e.target.value})} placeholder="Masalan: bu tasodif emas, tanlov edi"/></label>
          <details className="space-y-3"><summary className="cursor-pointer text-xs text-yellow-200">Qo‘shimcha manba yoki fakt kiritish (ixtiyoriy)</summary><label className="block text-xs">Mavzu manbalari (har qatorda bitta https havola)<textarea className={`${field} min-h-20`} maxLength={8000} value={work.vaultSources ?? ''} disabled={!!busy || !!work.script} onChange={e=>void update({vaultSources:e.target.value})}/></label>
          <label className="block text-xs">Mavzuga oid qo‘shimcha qaydlar<textarea className={`${field} min-h-24`} maxLength={6000} value={work.vaultEvidence ?? ''} disabled={!!busy || !!work.script} onChange={e=>void update({vaultEvidence:e.target.value})} placeholder="Tanlangan voqea haqida ishonchli manbadan tekshirgan faktlaringizni o‘z so‘zlaringiz bilan yozing: kim, qachon, nima sodir bo‘lgan; da’vo va tasdiqlangan holatni ajrating."/></label>
          <p className="text-xs text-amber-200">Havolalar va qaydlar AI’ga yuboriladi. Sayt havolalarni o‘qimaydi va qaydlar yoki ssenariy faktlarini avtomatik tasdiqlamaydi. Maxfiy ma’lumot kiritmang; nashrdan oldin o‘zingiz tekshiring.</p></details><p className="text-xs text-amber-200">Manba kiritish shart emas. AI yozgan faktlar avtomatik tekshirilmaydi.</p></div>}
        {work.niche !== 'vault_verse' && <label className="block max-w-48 text-xs text-gray-300">Bir kadr uchun soniya (taxminiy)<input className={field} type="number" min="2" max="15" step="0.5" value={work.secondsPerShot} disabled={!!busy || !!work.prompts || !!work.image} onChange={e => { const n = Number(e.target.value); if (n >= 2 && n <= 15) void update({ secondsPerShot: n }); }}/></label>}
        <p className="text-xs text-gray-400">Davomiylik — ssenariy uchun maqsad, kafolat emas: AI va bepul zaxira qisqaroq matn berishi mumkin. Yakuniy vaqt haqiqiy ovozdan olinadi.</p>
        {!work.research && !work.script && <label className="block max-w-xs text-xs text-gray-300">YouTube qidiruv manbasi<select className={field} disabled={!!busy} value={researchProvider} onChange={e=>setResearchProvider(e.target.value as YouTubeProvider)}><option value="free">Bepul manba (YouTube.js)</option><option value="shared">Saytning umumiy YouTube API’si</option><option value="google">Google (mavjud ulanish)</option><option value="composio">Composio (sinov)</option></select></label>}
        {!work.research && !work.script && <label className="block max-w-48 text-xs text-gray-300">Video chiqqan davr<select className={field} value={researchDays} disabled={!!busy} onChange={e=>setResearchDays(Number(e.target.value))}>{[7,14,30,90,365].map(days=><option key={days} value={days}>{days} kun</option>)}</select></label>}
        {!work.ideas && !work.idea && !work.script && <div className="space-y-2"><button className="btn btn-primary" disabled={!!busy || !!storageError} onClick={() => void researchAndIdeas()}><Sparkles size={16}/>{work.research ? 'Tahlil va g‘oyalarni davom ettirish' : 'Nishani tahlil qilish va g‘oyalar olish'}</button><p className="text-xs text-gray-400">Tanlangan nisha MCP orqali YouTube’da qidiriladi, keyin AI tahlil va g‘oyalar yaratadi. Ochiq video ma’lumotlari ishlatiladi; yopiq analitika alohida ruxsat talab qiladi. <Link className="text-yellow-300 underline" href="/dashboard/youtube">YouTube ulanishi</Link></p>{work.research && <p className="text-xs text-yellow-200">Bu ishning avvalgi tadqiqoti saqlangan ({studioResearchProvider(work) === 'mcp-niche' ? 'MCP nisha' : studioResearchProvider(work) === 'mcp' ? 'MCP kanal' : studioResearchProvider(work) === 'channel' ? 'kanal' : 'nisha'}). Yangidan MCP tadqiqoti uchun «Yangi ish» yarating; eski ishingiz o‘zgarmaydi.</p>}</div> }
      </section>
      {!work.idea && !work.script && <ManualTopicEntry key={`manual-topic-${work.id}`} disabled={!!busy || matching || !!storageError} onContinue={startManualTitle}/>}
      {researchPreview.length>0 && <MarketVideoGrid videos={researchPreview} searching={busy === 'research'}/>}
      {work.marketEvidence && <p className="text-xs text-gray-400">MCP: {work.marketEvidence.channelCount ?? 0} ta kanal, {work.marketEvidence.days ?? 0} kun ichida chiqqan videolar; kanal o‘rtachalarining o‘rtachasi {Number(work.marketEvidence.averageChannelViews || 0).toLocaleString()} ko‘rish. Bu videolarning hozirgacha jami ko‘rishlari, davr ichidagi ko‘rishlar emas.</p>}
      {work.marketEvidence?.topicQuery && <details className="text-xs text-gray-300"><summary className="cursor-pointer text-yellow-200">G‘oya mavzusi uchun YouTube qidiruvi: {work.marketEvidence.topicQuery}</summary><p className="mt-2">Ochiq YouTube qidiruv namunasi; aniq qidiruv hajmi noma’lum. Ko‘rishlar qidiruv soni emas, trend yoki natija kafolati yo‘q.</p><ul className="mt-2 space-y-1">{work.marketEvidence.topicVideos?.map(v=><li key={v.videoId}><a className="text-yellow-200 underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`} target="_blank" rel="noopener noreferrer">{v.title}</a> · {v.channelTitle} · {Number(v.viewCount || 0).toLocaleString()} jami ko‘rish</li>)}</ul></details>}
      {work.topicSearch && <details className="text-xs text-gray-300"><summary className="cursor-pointer text-yellow-200">Alohida YouTube qidiruvi: {work.topicSearch.query}</summary><p className="mt-2">Qidiruv hajmi noma’lum; bu ochiq video namunasi va ko‘rishlar qidiruv soni emas.</p>{work.topicSearch.error ? <p className="text-amber-200">Qidiruv bajarilmadi: {work.topicSearch.error}</p> : <><p>{work.topicSearch.videos?.length ?? 0} ta sarlavhasi mos video (25 tagacha natijadan).</p><ul className="mt-2 space-y-1">{work.topicSearch.videos?.map(v => <li key={v.videoId}><a className="text-yellow-200 underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`} target="_blank" rel="noopener noreferrer">{v.title}</a> · {v.channelTitle} · {Number(v.viewCount || 0).toLocaleString()} jami ko‘rish</li>)}</ul></>}</details>}
      {work.research?.competitorIdea && <details className={`${section} text-sm text-gray-300`}><summary className="cursor-pointer font-semibold text-yellow-200">Raqobatchi video mavzusi</summary><p className="mt-2 text-xs text-amber-200">Bu video sarlavhasi faqat mavzu uchun; faktlar yoki mualliflik huquqi kafolati emas. Mustaqil tekshiring, ssenariy va tasvirlarni ko‘chirmang.</p><a className="mt-2 block text-yellow-300 underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(work.research.competitorIdea.videoId)}`} target="_blank" rel="noopener noreferrer">{work.research.competitorIdea.title} · {work.research.competitorIdea.channelTitle}</a>{!work.research.wikinews && <p className="mt-2 text-xs text-amber-200">Mos Wikinews maqolasi aniqlanmadi. Wikipedia qo‘shimcha qidiriladi; maqola topilmasa AI matni tekshirilmagan bo‘ladi va mustaqil tekshiruv talab qiladi.</p>}</details>}
      {work.research?.wikinews && work.research.wikipedia && <details className={`${section} text-sm text-gray-300`}><summary className="cursor-pointer font-semibold text-yellow-200">G‘oya manbalari · Wikinews va Wikipedia</summary><p className="mt-2 text-xs text-amber-200">Wikinews — arxiv xabari; Wikipedia — kontekst. Bir mavzu chiqishi faktlar tasdiqlanganini anglatmaydi. Nashrdan oldin manbalar va sanalarni tekshiring; mualliflarni, havolalarni va tegishli CC litsenziya talablarini saqlang.</p><ul className="mt-2 list-inside list-disc"><li><a className="text-yellow-300 underline" href={work.research.wikinews.article.url} target="_blank" rel="noopener noreferrer">{work.research.wikinews.article.title} · Wikinews</a></li>{work.research.wikipedia.articles.map(a=><li key={a.pageId}><a className="text-yellow-300 underline" href={a.url} target="_blank" rel="noopener noreferrer">{a.title} · Wikipedia</a></li>)}</ul></details>}
      {work.niche === 'vault_verse' && work.script && !work.scriptWikipedia?.articles.length && !(work.idea && sourceMatchesIdea(work.research?.wikinews, work.idea)) && <p className="text-xs text-amber-200">Mos maqola topilmadi yoki qidiruv ishlamadi. Ssenariydagi da’volar tekshirilmagan; e’lon qilishdan oldin mustaqil tekshiring.</p>}
      {work.scriptWikipedia?.articles.length ? <details className={`${section} text-sm text-gray-300`}><summary className="cursor-pointer font-semibold text-yellow-200">Wikipedia manbalari ({work.scriptWikipedia.articles.length})</summary><p className="mt-2 text-xs text-amber-200">Avtomatik qidirilgan maqolalar: ular tanlangan hodisaga mos yoki to‘liq ekanligi kafolatlanmaydi. Wikipedia va AI matnidagi faktlarni mustaqil tekshiring. Wikipedia matni CC BY-SA asosida; havolalarni saqlang.</p><ul className="mt-2 list-inside list-disc">{work.scriptWikipedia.articles.map(a => <li key={a.pageId}><a href={a.url} target="_blank" rel="noopener noreferrer" className="text-yellow-300 underline">{a.title} · Wikipedia</a></li>)}</ul></details> : null}
      {work.niche === 'vault_verse' && work.script && <details className={`${section} text-sm text-gray-300`}><summary className="cursor-pointer font-semibold text-yellow-200">Faktlarni va manbalarni tekshirish</summary><p className="mt-2 text-xs text-amber-200">AI matni va sanalar avtomatik tasdiqlanmagan. Nashrdan oldin har bir sana, joy, raqam va iqtibosni mustaqil manbada tekshiring; afsona yoki taxminni belgilang.</p>{work.script.factCheck?.length ? <ul className="mt-2 list-inside list-disc">{work.script.factCheck.map((claim,i)=><li key={i}>{claim}</li>)}</ul> : <p className="mt-2">Avtomatik fakt ro‘yxati mavjud emas — ssenariyni qo‘lda tekshiring.</p>}<p className="mt-3 whitespace-pre-wrap break-all text-xs">{work.vaultSources || 'Manba havolalari kiritilmagan.'}</p></details>}
      {work.analysis && work.researchProvider !== 'manual' && <details className={`${section} text-sm text-gray-300`}><summary className="cursor-pointer font-semibold text-white">Nisha tahlilini ko‘rish{work.research ? ` · ${work.research.videoCount} ta video` : ''}</summary><div className="mt-3 space-y-3"><p>{work.analysis.analysis.marketSummary}</p>{work.analysis.analysis.successfulPatterns?.length > 0 && <div><strong className="text-yellow-200">Kuzatilgan yo‘nalishlar</strong><ul className="mt-1 list-inside list-disc">{work.analysis.analysis.successfulPatterns.map((item, i) => <li key={i}>{item}</li>)}</ul></div>}{work.analysis.analysis.contentGaps?.length > 0 && <div><strong className="text-yellow-200">G‘oya imkoniyatlari</strong><ul className="mt-1 list-inside list-disc">{work.analysis.analysis.contentGaps.map((item, i) => <li key={i}>{item}</li>)}</ul></div>}<p><strong className="text-yellow-200">Tavsiya:</strong> {work.analysis.analysis.recommendedDirection}</p><p className="text-xs text-gray-400">AI xulosalari qidiruvda topilgan ochiq videolar namunasiga asoslanadi; ular kafolatlangan natija yoki butun bozorning to‘liq o‘lchovi emas.</p></div></details>}
      {work.ideas && !work.idea && !work.script && <section className={`${section} space-y-4`}><p className="text-xs font-bold text-yellow-400">02 · TANLASH</p><h2 className="text-lg font-bold text-white">G‘oyani tanlang</h2><div className="grid gap-3 sm:grid-cols-2">{work.ideas.ideas.map((idea) => <button key={idea.id} type="button" disabled={!!busy} onClick={() => void prepare(idea)} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left hover:border-yellow-400/50"><strong className="block text-sm text-white">{idea.title}</strong><span className="mt-2 block text-xs text-gray-400">{idea.hook}</span>{work.niche === 'vault_verse' && idea.whyItWillWork && <span className="mt-2 block text-xs text-gray-400">AI taxmini: {idea.whyItWillWork}</span>}<span className="mt-3 inline-flex items-center gap-1 text-xs text-yellow-300">Tanlash va davom etish <ArrowRight size={13}/></span></button>)}</div></section>}
      {work.idea && !work.script && <section className={`${section} space-y-3`}>{work.ideaOrigin === 'manual' && <p className="text-xs text-amber-200">Sarlavha qo‘lda kiritilgan. YouTube tahlili o‘tkazilmagan; AI tayyorlagan faktlarni mustaqil tekshiring.</p>}<h2 className="text-lg font-bold text-white">Tanlangan g‘oya: {work.idea.title}</h2><button className="btn btn-primary" disabled={!!busy || !!storageError} onClick={() => void prepare()}>Ssenariyni yaratishda davom etish</button></section>}
      {isHistoryNiche(work.niche) && work.idea && !work.voiceover && !work.audioParts.length && !work.prompts && !work.image && !work.media.length && !work.flowStarted && <section className={`${section} space-y-3`}>
        <h2 className="text-xl font-semibold text-white">Tarixiy ssenariyni qo‘lda tahrirlash</h2>
        <p className="text-sm text-gray-300">AI matni sifatsiz bo‘lsa, tekshirilgan ovoz matnini shu yerga kiriting. Har bir paragraf alohida ovoz qismiga aylanadi. Ismlar, sanalar va dalillarni tekshiring.</p>
        {historyEdit?.workId === work.id ? <>
          <textarea aria-label="Tarixiy ovoz matni" className={`${field} min-h-64`} rows={14} maxLength={40000} value={historyEdit.text} disabled={!!busy} onChange={ev=>setHistoryEdit({workId:work.id,text:ev.target.value})}/>
          <p className="text-xs text-gray-400">{historyEdit.text.trim().split(/\s+/).filter(Boolean).length} so‘z</p>
          <div className="flex gap-2"><button className="btn btn-primary" disabled={!!busy || !!storageError || !historyEdit.text.trim()} onClick={()=>void saveHistoryNarration()}>Ssenariyni saqlash</button><button className="btn btn-secondary" disabled={!!busy} onClick={()=>setHistoryEdit(null)}>Bekor qilish</button></div>
        </> : <button className="btn btn-secondary" disabled={!!busy} onClick={()=>setHistoryEdit({workId:work.id,text:work.script?.structure.map(narrationOf).join('\n\n')??''})}>{work.script ? 'Ssenariyni tahrirlash' : 'Tayyor ssenariyni kiritish'}</button>}
      </section>}
      {work.script && <section className={`${section} space-y-4`}><p className="text-xs font-bold text-yellow-400">03 · SSENARIY VA OVOZ</p><h2 className="text-lg font-bold text-white">{work.script.title}</h2><div className="space-y-1 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200"><p>AI mavzuga moslik yoki faktlarni kafolatlamaydi. Ovozdan oldin matn va manbalarni tekshiring.</p>{scriptReviewWarnings(work).map((warning,i)=><p key={i}>⚠ {warning}</p>)}</div><p className="text-sm text-gray-300">Ssenariy: {work.script.metadata.wordCount} so‘z · {work.script.metadata.totalDuration} {work.voiceover ? `· Ovoz: ${work.voiceover.parts.length} qism` : `· Ovoz: ${work.audioParts.length}/${work.script.structure.length} qism`}</p>{work.measuredVoiceSeconds != null && <p className="text-xs text-amber-200">Haqiqiy ovoz: {Math.floor(Math.round(work.measuredVoiceSeconds) / 60)}:{String(Math.round(work.measuredVoiceSeconds) % 60).padStart(2, '0')} · Maqsad: {work.durationMinutes} daqiqa{Math.abs(work.measuredVoiceSeconds - work.durationMinutes * 60) > work.durationMinutes * 6 ? ' — davomiylik maqsaddan farq qiladi.' : ''}</p>}<details className="text-sm text-gray-300"><summary className="cursor-pointer text-yellow-200">Ssenariy matnini ko‘rish</summary><div className="mt-3 max-h-64 space-y-4 overflow-y-auto whitespace-pre-wrap">{work.script.structure.map(p => <p key={p.part}><strong>{p.part}-qism</strong><br/>{p.audio || p.content}</p>)}</div></details>{work.audioParts.length > 0 && <details className="text-sm text-gray-300"><summary className="cursor-pointer text-yellow-200">Ovoz qismlarini tinglash yoki saqlash</summary>{work.audioParts.map(p => <div key={p.part} className="mt-3"><p className="mb-1 text-xs">{p.part}-qism</p><audio controls src={audioFileUrl(p.audioUrl)} className="max-w-full"/><a className="text-xs text-yellow-300 underline" href={audioFileUrl(p.audioUrl)} download={`ovoz-${p.part}.${p.format === 'wav' ? 'wav' : 'mp3'}`}>Ovozni yuklab olish</a></div>)}</details>}
        {!work.voiceover && <button className="btn btn-primary" disabled={!!busy || !!storageError} onClick={() => void prepare()}>Ovozni yaratishda davom etish</button>}
        {work.idea && work.research && work.analysis && <div className="space-y-1"><button className="btn btn-secondary btn-sm" disabled={!!busy || matching || !!storageError || volatileId === work.id} onClick={() => void copyForNewScript()}>Mavzu bo‘yicha yangi ssenariy ishi yaratish</button><p className="text-xs text-gray-400">Eski ish va ovozlar saqlanadi; yangi ishga faqat mavzu, tadqiqot va sozlamalar ko‘chadi.</p></div>}
        {(work.audioParts.length > 0 || !!work.voiceover) && <div className="space-y-1"><button className="btn btn-secondary btn-sm" disabled={!!busy || matching || !!storageError || volatileId === work.id} onClick={() => void copyForNewVoice()}>Ovozni yangi ishda boshidan yaratish</button><p className="text-xs text-gray-400">Ssenariy va tadqiqot ko‘chiriladi; eski ish va ovozlar saqlanadi. Yangi ishda ovoz qayta yaratiladi.</p></div>}
        {imported && !work.image && <p className="text-xs text-amber-300">Kadr rejasi uchun avval tadqiqot va tahlil kerak. Mavjud loyiha alohida bo‘limda o‘zgarishsiz qoladi.</p>}
      </section>}
      <StudioThumbnail key={work.id} work={work} update={update} runTask={runThumbnailTask} disabled={!!busy || matching || !!storageError} active={busy.startsWith('thumbnail-')} progress={progress}/>
      {(work.niche === 'horror' || work.niche === 'horror_espanol') && <><StudioCodedHorror key={`coded-${work.id}`} work={work} mode={aiMode} onModeChange={setAiMode} runTask={runThumbnailTask} disabled={!!busy || matching || !!storageError} active={busy === 'coded-horror'} progress={progress}/><button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowHorrorFlow(value => !value)}>{showHorrorFlow ? 'Flow rasm bo‘limini yashirish' : 'Eski Flow rasm bo‘limini ko‘rsatish (ixtiyoriy)'}</button>{showHorrorFlow && <p className="text-xs text-amber-200">Quyidagi Flow bo‘limi statik rasmlar uchun, kodli animatsiya emas. Avvalgi ishlar va rasmlar saqlangan.</p>}</>}
      {(showHorrorFlow || (work.niche !== 'horror' && work.niche !== 'horror_espanol')) && work.voiceover && !work.image && !work.flowStarted && <StudioVisualMode key={`visual-mode-${work.id}`} value={studioVisualMode(work.visualMode) ?? 'images'} disabled={!!busy || matching || !!storageError} onChange={visualMode => { if (!operation.current && workRef.current?.id === work.id && !workRef.current.flowStarted && !workRef.current.image) void update({ visualMode }).catch(() => setError('Tanlovni saqlab bo‘lmadi.')); }}/>}
      {(showHorrorFlow || (work.niche !== 'horror' && work.niche !== 'horror_espanol')) && work.voiceover && !work.prompts && !work.image && <section className={`${section} space-y-3`}><p className="text-xs font-bold text-yellow-400">04 · KADR REJASI</p>{isHistoryNiche(work.niche) && <p className="text-sm text-gray-300">Tarix hujjatli film: har bir rasmga joyi yoziladi — arxiv, portret, polaroid, xarita, karta. Flow shu rasmlarni yaratadi, video esa shu 5 usulda yig‘iladi.</p>}{work.niche !== 'vault_verse' && !isHistoryNiche(work.niche) && <label className="block text-sm text-gray-300">Bir kadr uchun maqsadli soniya<input className={`${field} max-w-40`} type="number" min="2" max="15" step="0.5" value={work.secondsPerShot} disabled={!!busy} onChange={e => { const n = Number(e.target.value); if (n >= 2 && n <= 15) void update({ secondsPerShot: n }); }}/></label>}<p className="text-xs text-gray-400">{isHistoryNiche(work.niche) ? 'Rasm soni ovoz matnidan chiqadi. Xarita kod bilan chiziladi.' : 'Haqiqiy ovoz uzunligidan hisoblanadi; qismlar chegarasi va 200 rasm limiti sabab vaqt taxminiy.'}</p><button className="btn btn-primary" disabled={!!busy || !!storageError || imported} onClick={() => void prepare()}>Kadr rejasini tayyorlash</button></section>}
      {work.niche === 'vault_verse' && work.prompts && <p className="text-xs text-amber-200">Har bir prompt ssenariy bo‘lagiga bog‘langan. Kadr vaqti ovoz bo‘limi uzunligi va so‘zlar sonidan taxmin qilinadi; so‘zma-so‘z aniq sinxronlash va karaoke subtitrlar hali mavjud emas.</p>}
      {(showHorrorFlow || (work.niche !== 'horror' && work.niche !== 'horror_espanol')) && work.prompts && <section className={`${section} space-y-4`}><p className="text-xs font-bold text-yellow-400">04 · GOOGLE FLOW</p><h2 className="text-lg font-bold text-white">{work.prompts.length} ta rasm rejada</h2><label className="block text-xs text-gray-300">Rasm uslubi<textarea className={`${field} min-h-24`} value={work.style} disabled={!!busy || work.flowStarted} onChange={e => void update({ style: e.target.value })}/></label><details className="text-sm text-gray-300"><summary className="cursor-pointer text-yellow-200">Kadr promptlarini ko‘rish</summary><div className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs">{work.prompts.map(p => p.beatText ? `${p.prompt}\n   🎙 ${p.beatText}` : p.prompt).join('\n\n')}</div></details>
        {isHistoryNiche(work.niche) && work.prompts.some((p) => !visualRole(p.prompt)) && <p className="text-xs text-amber-200">Bu eski oddiy kadr rejasi. Tarix montaji uchun “Kadr rejasini ovozga moslab qayta tuzish” ni bosing, keyin Flow rasmlarni yangidan yaratadi.</p>}
        <button className="btn btn-secondary" disabled={!!busy || matching || !!storageError} onClick={() => void replanShots()}>Kadr rejasini ovozga moslab qayta tuzish</button>
        {!work.flowStarted ? <button className="btn btn-primary" disabled={!!busy || !!storageError || work.media.length > 0 || !canStartImageFlow(work.visualMode, work.prompts)} onClick={() => void startFlow()}>Flow’da rasmlarni yaratish</button> : <p className="text-sm text-amber-200">Flow ishga tushirilgan: {work.image?.totalImages ?? work.media.length}/{work.prompts.length} rasm olindi. Takroriy yuborish avtomatik qilinmaydi; to‘xtab qolsa Flow oynasidagi rasmlarni saqlang.</p>}
        <StudioFlowResume key={work.id} work={work} disabled={!!busy || matching || !!storageError} onMedia={async (items) => {
          const current = workRef.current;
          if (!current) throw new Error('Loyiha o‘zgargan. Avvalgi rasmlar saqlangan.');
          await update({ media: appendMissingFlowMedia(current, work.id, items) });
        }} onReuse={async (sourceId, targetId) => {
          const current = workRef.current;
          if (!current) throw new Error('Loyiha o‘zgargan. Avvalgi rasmlar saqlangan.');
          await update({ media: reuseExistingFlowMedia(current, work.id, sourceId, targetId) });
        }} onComplete={async () => { if (workRef.current?.id !== work.id) throw new Error('Loyiha o‘zgargan.'); await recoverImages(); }}/>
        <StudioFlowManualMedia key={`manual-${work.id}`} work={work} allowBeforeFlow={isHistoryNiche(work.niche)} disabled={!!busy || matching || !!storageError} onAdd={async (item) => { const current = workRef.current; if (!current || current.id !== work.id || operation.current || storageError) throw new Error('Loyiha o‘zgargan yoki band. Media saqlanmadi.'); await update({ media: appendExplicitFlowMedia(current, work.id, item) }); }}/>
        {work.flowStarted && !work.image && work.media.length < work.prompts.length && <label className="block text-xs text-gray-300">Flow oynasidan saqlangan yetishmayotgan rasmlarni qo‘shish ({work.prompts.length - work.media.length} ta kerak)<input className={field} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple disabled={!!busy || !!storageError} onChange={e => { void importMissing(Array.from(e.target.files ?? [])); e.target.value = ''; }}/><span className="mt-1 block">Rasmlarni faqat yetishmayotganlari bo‘lsa qo‘shing; joylashuvi keyin AI bilan tekshiriladi.</span></label>}
        {(work.flowStarted || isHistoryNiche(work.niche)) && !work.image && work.media.length === work.prompts.length && <button className="btn btn-secondary" disabled={!!busy || !!storageError} onClick={() => void recoverImages()}>Saqlangan kadrlarni tiklash</button>}
      </section>}
      {work.niche === 'vault_verse' && work.script && work.voiceover && work.prompts?.length && (work.flowStarted || !!work.image) && <section className={`${section} space-y-2`}><h2 className="font-bold text-white">Stickman rasmlar uchun alohida nusxa</h2><p className="text-xs text-gray-300">Hozirgi rasmlar avtomatik o‘zgarmaydi. Ssenariy, ovoz va kadr rejasi yangi ishga ko‘chiriladi; boshqa uslubdagi rasmlarni yaratish alohida Flow ishini talab qiladi.</p><button type="button" className="btn btn-secondary" disabled={!!busy || matching || !!storageError} onClick={() => void copyForStickman()}>Stickman uchun yangi ish yaratish</button></section>}
      {(partialImage || (work.image && work.image.complete === false)) && <section className={`${section} space-y-3`}><h2 className="text-lg font-bold text-white">Olingan kadrlar: {(partialImage ?? work.image)!.totalImages}</h2><p className="text-xs text-amber-200">Natija to‘liq emas. Mavjud kadrlarni saqlab oling; Flow’ga qayta yuborilmaydi.</p><div className="grid max-h-72 grid-cols-2 gap-2 overflow-auto sm:grid-cols-4">{(partialImage ?? work.image)!.images.flatMap(p => (p.shots ?? []).map((src, i) => <div key={`${p.part}-${i}`}>{src.startsWith('data:video/') ? <video src={imageFileUrl(src)} controls preload="metadata" className="aspect-video w-full rounded object-cover"/> : <img src={imageFileUrl(src)} alt={`${p.part}-qism`} className="aspect-video w-full rounded object-cover"/>}<a href={imageFileUrl(src)} download={`qism-${p.part}-kadr-${i+1}.${src.startsWith('data:video/webm') ? 'webm' : src.startsWith('data:video/') ? 'mp4' : src.startsWith('data:image/jpeg') ? 'jpg' : src.startsWith('data:image/webp') ? 'webp' : src.startsWith('data:image/gif') ? 'gif' : 'png'}`} className="text-xs text-yellow-300">Yuklab olish</a></div>))}</div></section>}
      {work.image && work.image.complete !== false && <section className="space-y-4"><div className={`${section} space-y-2`}><p className="text-xs font-bold text-yellow-400">05 · MOSLASH VA VIDEO</p><p className="text-sm text-gray-300">AI rasm mazmunini ovoz matniga moslaydi. Natija taxminiy; tartib tasdiqlangach ixtiyoriy harakatni tanlab, videoni yig‘ing.</p></div><ImageOrderReview image={work.image} script={work.script ?? null} voiceoverOverride={work.voiceover ?? null} onBusyChange={setMatching} disabled={!!busy} onChange={(image) => { setTimeline(null); setPreviewPosition(null); if (mp4.url) setVideoOutdated(true); void update({ image, motionFrames: [], cinematicCards: [] }).catch(() => {}); }}/>
        {motionSlots && <StudioEffects key={`effects-${work.id}`} slots={motionSlots} clips={work.motionClips ?? []} savedCueCount={work.soundEffects?.length ?? 0} disabled={!!busy || matching || !!storageError} onClip={async (frame, clip) => { const current = workRef.current; if (!current || current.id !== work.id || operation.current || storageError) throw new Error('Loyiha o‘zgardi yoki xotira band. Video saqlanmadi.'); if (clip && current.motionClips?.some(c => c.frame === frame)) throw new Error('Bu kadrda video allaqachon bor.'); const motionClips = [...(current.motionClips ?? []).filter(c => c.frame !== frame), ...(clip ? [clip] : [])]; await update({ motionClips }); setTimeline(null); if (mp4.url) setVideoOutdated(true); }}/>}
        {motionSlots && <StudioCinematicCards key={work.id} slots={motionSlots} selections={work.cinematicCards ?? []} motionFrames={selectedMotion} disabled={!!busy || matching || !!storageError} onChange={changeCards} onAutoSelect={autoCards}/>}
        {motionSlots && work.script && work.voiceover && <StudioVeoIntro key={`veo-${work.id}`} title={work.script.title} niche={work.niche} clips={work.introClips ?? []} wordSync={work.wordSync !== false} disabled={!!busy || matching || !!storageError}
          getFrames={async () => { const c = workRef.current!; return (await buildSynchronizedTimeline(c.script!, c.voiceover!, c.image!, measureAudioDuration, audioFileUrl, imageFileUrl)).frames; }}
          onClips={(introClips) => { setTimeline(null); if (mp4.url) setVideoOutdated(true); void update({ introClips }).catch(() => setError('Veo kliplarini saqlab bo‘lmadi.')); }}
          onWordSync={(wordSync) => { setTimeline(null); if (mp4.url) setVideoOutdated(true); void update({ wordSync }).catch(() => {}); }}/>}
        {motionSlots && <div className={`${section} space-y-4`}>
          <div><p className="text-xs font-bold text-yellow-400">06 · HUJJATLI KADR HARAKATI</p><h2 className="mt-1 text-lg font-bold text-white">Ayrim rasmlarga yengil aylanish</h2><p className="mt-1 text-sm text-gray-400">Obyekt markazda joylashgan rasmlarni tanlang. Rasmning markazi va xira foni turlicha siljiydi; bu taxminiy 2.5D effekt. Obyekt aniq ajratilmaydi, orqa tomoni yaratilmaydi va bu haqiqiy 180° 3D aylanish emas.</p></div>
          <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${filmOn ? 'border-yellow-400 bg-yellow-400/5' : 'border-white/10'}`}><input type="checkbox" className="mt-1" checked={filmOn} disabled={!!busy || matching || !!storageError} onChange={e => changeFilmLook(e.target.checked)}/><span><span className="block text-sm font-semibold text-white">Arxiv film VFX — barcha kadrlarga</span><span className="block text-xs text-gray-400">Har bir rasm Ken Burns (sekin surilish va yaqinlashish), sepiya, proyektor miltillashi, kadr titrashi, film donadorligi, chiziq va changlar, vinyetka bilan chiqadi; kadrlar bir-biriga eriydi (dissolve). O‘tishlar ovozdagi o‘z vaqtida boshlanadi.</span></span></label>
          <p className="text-xs text-gray-300">Tanlangan: {selectedMotion.length} ta. Harakat ovoz vaqtini va rasm tartibini o‘zgartirmaydi.</p>
          <div className="grid max-h-80 grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
            {motionSlots.map((slot, index) => {
              const num = index + 1;
              const isVideo = slot.src.startsWith('data:video/') || slot.src.includes('/storage/videos/');
              return <label key={`${slot.part}-${slot.shot}`} className={`rounded-lg border p-2 ${selectedMotion.includes(num) ? 'border-yellow-400 bg-yellow-400/5' : 'border-white/10'} ${isVideo ? 'opacity-50' : 'cursor-pointer'}`}>
                {isVideo ? <div className="grid aspect-video place-items-center bg-black text-xs text-gray-400">Video kadr</div> : <img src={imageFileUrl(slot.src)} loading="lazy" alt={`${num}-kadr`} className="aspect-video w-full rounded object-cover"/>}
                <span className="mt-2 flex items-center gap-2 text-xs text-white"><input type="checkbox" aria-label={`${num}-kadrga perspektiva harakati`} checked={selectedMotion.includes(num)} disabled={isVideo || !!busy || matching || !!storageError} onChange={e => changeMotion(num, e.target.checked)}/> #{String(num).padStart(2, '0')} · 2.5D effekt</span>
              </label>;
            })}
          </div>
          {sampleSlot && sampleNum && <div className="space-y-2"><p className="text-xs text-gray-300">#{sampleNum} kadr harakatini sinash (ovozsiz namuna)</p><RemotionPreview key={`${work.id}-${sampleNum}`} frames={[{ num: sampleNum, prompt: sampleSlot.prompt, src: imageFileUrl(sampleSlot.src), startSec: 0, durationSec: 3.5, sceneNum: sampleSlot.part, motion: 'perspective-sweep', ...(filmOn ? { look: filmLookForNiche(work.niche, work.filmLook) } : {}) }]} aspectRatio="16:9" subtitles={false}/></div>}
          <div className="flex flex-wrap gap-2"><button className="btn btn-secondary" disabled={!!busy || matching || !!storageError} onClick={() => void prepareTimeline('preview')}>Ovoz bilan oldindan ko‘rish</button><button className="btn btn-primary" disabled={!!busy || matching || !!storageError} onClick={() => void prepareTimeline('export')}>{mp4.url ? 'MP4 qayta yig‘ish' : 'Videoni yig‘ish'}</button></div>
        </div>}
        {mp4.state.stage === 'error' && <p role="alert" className="rounded-xl border border-red-500/30 p-4 text-sm text-red-300">{mp4.state.message}</p>}
        {timeline && !busy && <div className="space-y-2"><p className="text-sm text-gray-300">Ovoz bilan oldindan ko‘rish</p><RemotionPreview frames={timeline.frames} audioTracks={timeline.audio} sfxTracks={timeline.sfxTracks} aspectRatio="16:9" subtitles={false}/></div>}
        {mp4.url && <div className={`${section} space-y-3`}><p className="flex items-center gap-2 text-emerald-300"><Check size={17}/> {videoOutdated ? 'Oldingi MP4: yangi o‘zgarishlar kiritilmagan' : 'Video tayyor'}</p><video controls src={mp4.url} className="w-full rounded-xl bg-black"/><a className="btn btn-primary" href={mp4.url} download={mp4.fileName}><Film size={16}/> MP4 yuklab olish</a><p className="text-xs text-amber-200">{cloudId===work.id ? "Bulut nusxasi muvaffaqiyatli saqlangan bo‘lsa, MP4 ni qayta ochishingiz mumkin. Mahalliy nusxani ham yuklab oling." : "MP4 vaqtincha shu oynada. Sahifani yangilashdan oldin yuklab oling."}</p></div>}
      </section>}
      {mp4.url && !videoOutdated && work.script && <StudioUpload key={`${work.id}-${mp4.url}`} videoUrl={mp4.url} fileName={mp4.fileName} script={work.script} thumbnailUrl={work.thumbnail?.imageUrl} disabled={!!busy || matching} onBusyChange={value => setBusy(value ? 'upload' : '')}/>}
      <div className="text-xs text-gray-400">Qo‘shimcha sozlamalar va avvalgi ishlar eski bo‘limlarda ham mavjud. <Link className="text-yellow-300 underline" href="/dashboard/settings">API sozlamalari</Link></div>
    </>}
  </div>;
}

