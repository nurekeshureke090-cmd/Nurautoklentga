'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Film, Ghost, Loader2, Mic, Play, RefreshCw, Sparkles, Upload, Wand2 } from 'lucide-react';
import { audioDurationSec } from '@/lib/aistudio-tts';
import { generateHorrorPiperSample, generateHorrorPiperVoice } from '@/lib/horror2d/piper-voice';
import type { PiperPacing } from '@/lib/horror2d/piper-store';
import type { CaptionWord, HorrorBeat, HorrorFormat, HorrorIdea, HorrorLanguage, HorrorProject, HorrorStyle, HorrorSubgenre } from '@/lib/horror2d/types';
import { generateHorrorIdeas, generateHorrorScript, generateOutline } from '@/lib/horror2d/ai';
import { createHorrorTextAI, type HorrorAiMode } from '@/lib/horror2d/text-ai';
import { aiApi, type HorrorGatewayCatalog, type HorrorGatewayProbe } from '@/lib/api';
import { lintHorrorScript } from '@/lib/horror2d/script-lint';
import { buildStoryboard, planCast, sentenceTimings } from '@/lib/horror2d/storyboard';
import { generateUniqueCast } from '@/lib/horror2d/cast';
import { analyzeVoice } from '@/lib/horror2d/lipsync';
import { buildCaptionWords } from '@/lib/horror2d/render';
import { exportHorrorMp4, type ExportProgress } from '@/lib/horror2d/export';
import { loadAudio, loadArchivedAudio, replaceAudioPreservingPrevious, type StoredAudio } from '@/lib/horror2d/store';
import { CINEMATIC_DEMO_IDEA,CINEMATIC_DEMO_SCRIPT } from '@/lib/horror2d/cinematic-demo';
import {LONG_DEMO_IDEA,LONG_DEMO_SCRIPT} from '@/lib/horror2d/long-demo';
import HorrorCanvasPreview from '@/components/horror2d/HorrorCanvasPreview';

const section = 'rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6 space-y-3';
const field = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
const KEY = 'nurauto.horror.v1';

const SUBGENRE_UZ: Record<HorrorSubgenre, string> = {
  urban_mystery: 'Shahar sirlari', night_travel: 'Tungi safar', regional_folklore: 'Xalq rivoyatlari', tech_glitch: 'Texnologik nosozlik',
  night_shift: 'Tungi smena', school_hostel: 'Maktab / yotoqxona', family_secret: 'Oilaviy sir', time_loop: 'Vaqt halqasi',
  old_era: 'Eski davr', emotional_supernatural: 'Hissiy g‘ayritabiiy',
};
const DANGER_WORDS = ['bhoot', 'bhut', 'chudail', 'khoon', 'maut', 'darr', 'cheekh', 'aatma', 'saaya', 'shaitan', 'ghost', 'blood', 'death', 'scream', 'dead', 'demon', 'spirit', 'arvoh', 'qon', 'o\'lim', 'o‘lim', 'jin', 'alvasti', 'qo\'rquv', 'qo‘rquv', 'baqiriq', 'jon'];

function newProject(language: HorrorLanguage, style: HorrorStyle, format: HorrorFormat, minutes: number): HorrorProject {
  return { id: `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, createdAt: Date.now(), language, style, format, minutes, ideas: [], outline: [], script: '', cast: [], shots: [] };
}
function readProjects(): HorrorProject[] {
  try { const r = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(r) ? r.filter((p): p is HorrorProject => !!p && typeof p.id === 'string') : []; } catch { return []; }
}
function writeProject(p: HorrorProject) {
  try { localStorage.setItem(KEY, JSON.stringify([p, ...readProjects().filter(x => x.id !== p.id)].slice(0, 10))); } catch { /* quota */ }
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'qorqinchli-hikoya';
const rnd = () => Math.random().toString(36).slice(2, 8);

export default function HorrorPage() {
  const [project, setProject] = useState<HorrorProject>(() => newProject('en', 'cutout_ink', 'film', 5));
  const [sample, setSample] = useState('');
  const [pacing, setPacing] = useState<PiperPacing>('suspense');
  const [archives, setArchives] = useState<StoredAudio[]>([]);
  const [aiMode, setAiMode] = useState<HorrorAiMode>('server');
  const [gatewayCatalog,setGatewayCatalog]=useState<HorrorGatewayCatalog|null>(null);
  const [gatewayModel,setGatewayModel]=useState('auto-select');
  const [gatewayResults,setGatewayResults]=useState<HorrorGatewayProbe[]>([]);
  const [activeModel,setActiveModel]=useState('');
  const [verifiedModels,setVerifiedModels]=useState<string[]>([]);
  useEffect(()=>{try{const pref=localStorage.getItem('nurauto.horror.gateway-model');if(pref)setGatewayModel(pref);const saved=JSON.parse(localStorage.getItem('nurauto.horror.verified-models')||'[]');if(Array.isArray(saved))setVerifiedModels(saved.filter(x=>typeof x==='string').slice(0,5));}catch{/* optional storage */}},[]);
  function selectGatewayModel(model:string){
    setGatewayModel(model);
    try{localStorage.setItem('nurauto.horror.gateway-model',model);}catch{/* optional storage */}
  }
  const [customTopic, setCustomTopic] = useState('');
  const [audio, setAudio] = useState<{ bytes: Uint8Array; mimeType: string } | null>(null);
  const [audioLoading, setAudioLoading] = useState(true);
  const [mouth, setMouth] = useState<Float32Array | null>(null);
  const [captions, setCaptions] = useState<CaptionWord[] | null>(null);
  const [busy, setBusy] = useState('');
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [storageNotice,setStorageNotice]=useState('');
  const volatileId=useRef<string|null>(null);
  const [exportUrl, setExportUrl] = useState('');
  const [exportName, setExportName] = useState('');
  const [exportPct, setExportPct] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const inFlight = useRef(false);

  const patch = useCallback((p: Partial<HorrorProject>) => setProject(cur => ({ ...cur, ...p })), []);

  useEffect(() => {
    const last = readProjects()[0];
    if (last) {
      setProject(last);
      void loadArchivedAudio(last.id).then(setArchives).catch(() => undefined);
      void loadAudio(last.id).then(a => { if (a) { setAudio(a); void analyzeVoice(a.bytes).then(v => setMouth(v.mouth)).catch(() => undefined); } }).finally(() => setAudioLoading(false));
    } else setAudioLoading(false);
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded&&volatileId.current!==project.id) writeProject(project); }, [project, loaded]);
  useEffect(() => () => { abort.current?.abort(); }, []);
  useEffect(() => () => { if (exportUrl) URL.revokeObjectURL(exportUrl); }, [exportUrl]);
  useEffect(() => () => { if (sample) URL.revokeObjectURL(sample); }, [sample]);

  const projectLanguage = 'en' as const;
  const lint = useMemo(() => lintHorrorScript(project.script, project.minutes, projectLanguage), [project.script, project.format, project.minutes, projectLanguage]);
  const audioUrl = useMemo(() => audio ? URL.createObjectURL(new Blob([audio.bytes.slice().buffer as ArrayBuffer], { type: audio.mimeType })) : '', [audio]);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);
  const archivedUrls = useMemo(() => archives.map(a => URL.createObjectURL(new Blob([a.bytes.slice().buffer as ArrayBuffer], {type:a.mimeType}))), [archives]);
  useEffect(() => () => { archivedUrls.forEach(url => URL.revokeObjectURL(url)); }, [archivedUrls]);

  const run = async (name: string, fn: (signal: AbortSignal) => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    const c = new AbortController(); abort.current = c;
    setBusy(name); setError(''); setStage('');
    try { await fn(c.signal); }
    catch (e) { if (c.signal.aborted) setStage('Bekor qilindi.'); else { const msg=e instanceof Error?(e.message||e.name):String(e||'Noma’lum xatolik'); console.error('Horror pipeline:',name,e); setError(msg); setStage('Jarayon to‘xtadi: '+msg); } }
    finally { if (abort.current === c) abort.current = null; inFlight.current = false; setBusy(''); }
  };

  const minutesFor = () => project.minutes;

  const textAI = () => createHorrorTextAI(aiMode,setStage,{model:gatewayModel,fallbacks:verifiedModels.filter(m=>m!==gatewayModel).slice(0,5),onModel:setActiveModel});
  const fetchGateway=()=>run('gateway-models',async signal=>{
    const catalog=await aiApi.horrorGatewayModels(signal);setGatewayCatalog(catalog);
    setStage('FreeLLMAPI: '+catalog.catalog.message+' · '+catalog.configured.length+' sozlangan model.');
  });
  const probeGateway=(single?:string)=>run('gateway-probe',async signal=>{
    const catalog=gatewayCatalog??await aiApi.horrorGatewayModels(signal);setGatewayCatalog(catalog);
    const candidates=single?[single]:catalog.configured.slice(0,20);
    const results:HorrorGatewayProbe[]=[];
    for(const [index,model] of candidates.entries()){
      if(signal.aborted)throw new DOMException('Bekor qilindi','AbortError');
      setStage(`FreeLLMAPI model testi: ${index+1}/${candidates.length} · ${model}`);
      const result=await aiApi.horrorGatewayProbe(model,signal);results.push(result);
      setGatewayResults(cur=>[...cur.filter(x=>x.model!==model),result]);
      // A shared key or gateway quota failure needs attention, not another round of failed requests.
      if(result.status===401||result.status===402||result.status===429||result.state==='network')break;
    }
    const successful=results.filter(r=>r.state==='ok').map(r=>r.model);
    setVerifiedModels(cur=>{const next=[...new Set([...successful,...cur.filter(m=>!results.some(r=>r.model===m&&r.state!=='ok'))])].slice(0,5);try{localStorage.setItem('nurauto.horror.verified-models',JSON.stringify(next));}catch{}return next;});
    setStage(`Tekshirildi: ${results.length}/${candidates.length} · matn qaytargan: ${successful.length}. Namunalarni o‘qing, eng yaxshisini tanlang.`);
  });
  const confirmTextAI = () => aiMode !== 'server' || window.confirm('Mavzu, reja yoki ssenariy mavjud FreeLLMAPI gateway’iga yuboriladi. Tanlangan model, kerak bo‘lsa sozlangan zaxira model ishlatiladi. Kvota yoki xarajat bo‘lishi mumkin. Davom etilsinmi?');
  const getIdeas = () => { if (confirmTextAI()) return run('ideas', async (s) => { patch({ ideas: await generateHorrorIdeas(projectLanguage, textAI(), s) }); }); };
  const pickIdea = (idea: HorrorIdea) => patch({ idea: { ...idea, format: project.format }, outline: [], script: '', captionScript: undefined, cast: [], shots: [] });
  const useCustom = () => {
    const t = customTopic.trim(); if (!t) return;
    pickIdea({ subgenre: 'family_secret', format: project.format, title: t.slice(0, 60), hook: t, twistHint: '' });
  };
  const makeOutline = () => project.idea && confirmTextAI() && run('outline', async (s) => { patch({ outline: await generateOutline(project.idea!, project.format, project.minutes, projectLanguage, textAI(), s) }); });
  const makeScript = () => project.idea && confirmTextAI() && run('script', async (s) => {
    const script = await generateHorrorScript(project.idea!, project.outline, minutesFor(), projectLanguage, textAI(), s, { checkpointId: project.id, onProgress: setStage });
    patch({ script, captionScript: undefined, shots: [] });
    setStage('Ssenariy yozildi: barcha boblar tekshirildi.');
  });

  const setVoiceAudio = async (bytes: Uint8Array, mimeType: string, signal: AbortSignal, narration?:HorrorProject['narration']) => {
    const a = await analyzeVoice(bytes);
    if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    if (project.audioDuration && !audio) throw new Error('Avvalgi ovoz hali tiklanmadi. Uni saqlash uchun sahifani yangilab, ovoz tiklanishini tekshiring.');
    try { await replaceAudioPreservingPrevious(project.id, { bytes, mimeType }, audio); volatileId.current=null;setStorageNotice(''); }
    catch(e) {
      // Never replace a previous recording if its archive failed. A fresh project can still export from RAM.
      if(project.audioDuration||audio||!(e instanceof DOMException&&e.name==='QuotaExceededError'))throw e;
      volatileId.current=project.id;
      setStorageNotice('Brauzer xotirasi to‘la. Yangi ovoz faqat ushbu oynada saqlanadi; sahifani yangilashdan avval MP4 yuklab oling.');
    }
    setAudio({ bytes, mimeType }); setMouth(a.mouth);
    patch({ audioDuration: a.duration, narration, shotsAudioStale: project.shots.length > 0 }); setCaptions(null);
    void loadArchivedAudio(project.id).then(setArchives).catch(() => undefined);
  };

  const confirmNewVoice = () => !audio && !project.audioDuration || window.confirm('Yangi ovoz faol ovoz bo‘ladi. Avvalgi ovoz alohida saqlanadi; eski kadrlar saqlanadi, ammo yangi ovoz uchun kadrlarni qayta yaratish kerak. Davom etilsinmi?');
  const piperVoice = () => confirmNewVoice() && run('voice', async signal => {
    if (project.audioDuration && !audio) throw new Error('Avvalgi ovoz hali tiklanmadi. Uni saqlash uchun sahifani yangilang.');
    const wav = await generateHorrorPiperVoice(project.id, project.script, signal, setStage, undefined, pacing);
    await setVoiceAudio(wav.bytes, 'audio/wav', signal, wav.narration);
    setStage(`Piper ovozi tayyor: ${Math.round(wav.duration)} s.`);
  });

  const previewVoice = () => run('sample', async signal => {
    const result = await generateHorrorPiperSample(pacing, signal, setStage);
    if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    setSample(URL.createObjectURL(new Blob([result.bytes.slice().buffer as ArrayBuffer], {type: 'audio/wav'}))); setStage('Piper namunasi tayyor.');
  });

  const uploadVoice = (f: File | null) => f && confirmNewVoice() && run('upload', async signal => {
    const bytes = new Uint8Array(await f.arrayBuffer());
    await setVoiceAudio(bytes, f.type || 'audio/mpeg', signal);
    setStage(`Ovoz yuklandi: ${f.name}`);
  });

  const buildShots = async (seed: string, cast: HorrorProject['cast'], captionScript: string, signal?: AbortSignal) => {
    const dur = project.audioDuration ?? (audio ? await audioDurationSec(audio.bytes, audio.mimeType) : 0);
    if (!(dur > 0)) throw new Error('Avval ovoz yarating yoki yuklang.');
    const shots = buildStoryboard(project.script, dur, cast, { style: project.style, seed, language: projectLanguage, narration:project.narration });
    const words = sentenceTimings(captionScript, dur).flatMap(t => buildCaptionWords(t.text, t.start, t.end, DANGER_WORDS));
    if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    setCaptions(words);
    patch({ shots, cast, captionScript, audioDuration: dur, shotsAudioStale: false });
  };

  const createFrames = () => confirmTextAI() && run('frames', async (signal) => {
    if (!project.idea) throw new Error('Avval g‘oyani tanlang.');
    setStage('Qahramonlar rejalashtirilmoqda…');
    const seeds = await planCast(project.idea, project.script, projectLanguage, textAI(), signal, () => setStage('AI javobi o‘qilmadi, qahramonlar qayta so‘ralmoqda…'));
    if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    const cast = generateUniqueCast(project.id + rnd(), seeds);
    setStage('Subtitrlar tayyorlanmoqda…');
    const cap = project.script;
    setStage('Kadrlar yaratilmoqda…');
    await buildShots(rnd(), cast, cap, signal);
    setStage('Kadrlar tayyor.');
  });
  const rerollCast = () => run('cast', async () => {
    const seeds = project.cast.map(c => ({ id: c.id, name: c.name, role: c.role, gender: c.gender }));
    await buildShots(rnd(), generateUniqueCast(project.id + rnd(), seeds), project.captionScript ?? project.script);
  });
  const reshuffle = () => run('shots', async () => { await buildShots(rnd(), project.cast, project.captionScript ?? project.script); });

  const exportMp4 = () => run('export', async (signal) => {
    if (!audio) throw new Error('Ovoz yo‘q.');
    setExportUrl(''); setExportPct(0);
    const blob = await exportHorrorMp4(project, audio, captions, (p: ExportProgress) => { setExportPct(p.progress); setStage(p.message); }, signal,project.minutes>=20?{width:1280,height:720,fps:12,bitrate:850_000}:undefined);
    setExportUrl(URL.createObjectURL(blob)); setExportName(`${slug(project.idea?.title ?? '')}.mp4`);
    setStage(`MP4 tayyor (${(blob.size / 1048576).toFixed(1)} MB).`);
  });

  // A separate short, original story exercises the actual narration, director and MP4 pipeline.
  const createCinematicDemo = (long=false) => {
    if(!window.confirm(long?'30 daqiqaga mo‘ljallangan The Station That Remembered — original film. Piper ovozi va 720p, 12 FPS uzun MP4 brauzerda yaratiladi, uzoq vaqt olishi mumkin. Eski loyiha saqlanadi. Davom etilsinmi?':'Yangi original The Last Signal sinovi: Piper ovozi va 720p MP4 avtomatik yaratiladi. Davom etilsinmi?'))return;
    void run('cinematic-demo',async signal=>{
      const next={...newProject('en','cutout_ink','film',long?30:1),idea:long?LONG_DEMO_IDEA:CINEMATIC_DEMO_IDEA,script:long?LONG_DEMO_SCRIPT:CINEMATIC_DEMO_SCRIPT};
      setStage('Original horror ssenariysi tayyor. Piper ovozi yaratilmoqda…');
      const wav=await generateHorrorPiperVoice(next.id,next.script,signal,setStage,undefined,long?'normal':'suspense',false,long?1800:undefined);
      setStage("Barcha ovoz bo‘laklari tayyor. Ovoz tahlil qilinmoqda…");
      const voice=await analyzeVoice(wav.bytes);
      if(signal.aborted)throw new DOMException('Bekor qilindi','AbortError');
      setStage("Ovoz tayyor. Loyiha saqlanmoqda…");
      let saved=true;
      try { await replaceAudioPreservingPrevious(next.id,{bytes:wav.bytes,mimeType:'audio/wav'},null); }
      catch(e) { if(!(e instanceof DOMException&&e.name==='QuotaExceededError'))throw e; saved=false; }
      volatileId.current=saved?null:next.id;
      setStorageNotice(saved?'':'Brauzer xotirasi to‘la. Sinov ovozi faqat ushbu oynada; MP4 tayyor bo‘lgach yuklab oling. Eski loyihalar saqlandi.');
      const cast=generateUniqueCast(next.id,[{id:'mara',name:'Mara',role:'hero',gender:'female'},...(long?[{id:'ellis',name:'Ellis',role:'side' as const,gender:'male' as const},{id:'supervisor',name:'Supervisor',role:'elder' as const,gender:'male' as const}]:[])]).map(c=>c.id==='mara'?{...c,outfit:'shirt_pants' as const,hairStyle:'bob_cut' as const,outfitColor:'#4c6466',accentColor:'#aba38d'}:c.id==='ellis'?{...c,outfit:'uniform' as const,hairStyle:'parted_male' as const,outfitColor:'#4d5059',accentColor:'#967957'}:c);
      const shots=buildStoryboard(next.script,voice.duration,cast,{style:next.style,seed:next.id,language:'en',narration:wav.narration});
      const full={...next,cast,shots,audioDuration:voice.duration,narration:wav.narration,shotsAudioStale:false};
      setProject(full);setAudio({bytes:wav.bytes,mimeType:'audio/wav'});setMouth(voice.mouth);setCaptions(null);setArchives([]);setExportPct(0);
      setStage('Ssenariyga mos '+shots.length+' kadr tayyor; MP4 render qilinmoqda…');
      const blob=await exportHorrorMp4(full,{bytes:wav.bytes,mimeType:'audio/wav'},null,p=>{setExportPct(p.progress);setStage(p.message);},signal,{width:1280,height:720,fps:long?12:24,bitrate:long?850_000:undefined,fragmented:true});
      if(signal.aborted)throw new DOMException('Bekor qilindi','AbortError');
      setExportUrl(URL.createObjectURL(blob));setExportName(long?'The_Station_That_Remembered_NurAuto.mp4':'The_Last_Signal_NurAuto.mp4');
      setStage('MP4 tayyor: '+voice.duration.toFixed(1)+' soniya · '+shots.length+' kadr · '+new Set(shots.map(x=>x.directed?.location)).size+' joy.'+(saved?'':' Xotira to‘la: MP4 ni hozir yuklab oling.'));
    });
  };

  const Spin = ({ n }: { n: string }) => busy === n ? <Loader2 className="animate-spin" size={16} /> : null;
  const ready = project.shots.length > 0 && !project.shotsAudioStale;

  return <div className="mx-auto max-w-5xl space-y-6 pb-16">
    <header><Link href="/dashboard/horror/cinematic" className="mb-3 inline-block rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600">Illustrated Horror Cinema — yangi neyron ovoz va 2D tasvirlar →</Link>
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white"><Ghost /> Qo‘rqinchli 2D studiya</h1>
      <p className="mt-1 text-sm text-gray-400">Videolar kod bilan chiziladi: 2D qo‘g‘irchoq animatsiya, AI rasmlardan slayd-shou emas. Monetizatsiya uchun xavfsiz, hech qanday suv belgisi yo‘q. Hammasi brauzeringizda bajariladi.</p>
    </header>
    {storageNotice&&<div role="status" className="rounded-lg border border-amber-400/30 p-3 text-sm text-amber-200">{storageNotice}</div>}<section className={section}><h2 className="font-bold text-white">Cinematic Horror · ssenariyga mos sahnalar</h2><p className="text-sm text-gray-300">Qo‘lda chizilgan uslubdagi 2D fonlar, yangi segmentli personajlar, Piper WAV bo‘laklariga mos kadrlar, jonli kamera, yomg‘ir/qor va harakatlar. Kadrlar gap mazmuniga qoidalar asosida moslanadi; mavjud eski loyihalar qayta yaratmaguningizcha o‘zgarmaydi.</p><button type="button" className="btn btn-primary" disabled={!!busy||!loaded||audioLoading} onClick={()=>createCinematicDemo(false)}>The Last Signal — qisqa Horror MP4 sinovi</button><button type="button" className="btn btn-primary" disabled={!!busy||!loaded||audioLoading} onClick={()=>createCinematicDemo(true)}>The Station That Remembered — 30 daqiqalik avtomatik film</button>{busy==='cinematic-demo' && <div className="h-2 w-full overflow-hidden rounded bg-white/10"><div className="h-full bg-red-600" style={{ width: `${Math.round(exportPct*100)}%` }} /></div>}</section><div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-100"><Link className="font-semibold underline" href="/dashboard/horror/reference">Yangi reference Horror Story jarayonini ochish →</Link><p className="mt-1 text-xs">Alohida ish: mavzu, ssenariy va ovoz bosqichlari. Namunaga mos animatsiya hali tayyor emas; mavjud loyihalar o‘zgarmaydi.</p></div>
    {error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    {busy && <div className="flex items-center gap-3 text-sm text-yellow-200"><Loader2 className="animate-spin" size={16} />{stage || 'Ishlanmoqda…'}<button type="button" className="btn btn-secondary" onClick={() => abort.current?.abort()}>Bekor qilish</button></div>}
    {!busy && stage && <p role="status" className="text-sm text-yellow-200">{stage}</p>}

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">01 · SOZLASH</p>
      <label className="block text-xs text-gray-300">Hikoya uchun AI<select className={field} value={aiMode} disabled={!!busy} onChange={e => setAiMode(e.target.value as HorrorAiMode)}><option value="server">FreeLLMAPI (mavjud gateway)</option><option value="local">WebLLM — brauzerda (tajriba)</option></select></label>
      <p className="text-xs text-gray-400">{aiMode === 'local' ? 'WebLLM mos GPU va WebGPU talab qiladi. Model birinchi marta yuklanadi; uzoq ssenariylar to‘liq chiqmasligi mumkin. Server AI’ga avtomatik o‘tilmaydi.' : 'Mavjud FreeLLMAPI gateway’i. Model tanlash va tekshirish mumkin; API kaliti brauzerga yuborilmaydi. Kvota, ulanish yoki model xatosi aniq ko‘rsatiladi.'}</p>
      {aiMode==='server'&&<div className="rounded-xl border border-white/10 space-y-3 p-3">
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-secondary" type="button" disabled={!!busy} onClick={()=>void fetchGateway()}>Model ro‘yxatini olish</button>
          <button className="btn btn-secondary" type="button" disabled={!!busy} onClick={()=>window.confirm('Sozlangan FreeLLMAPI modellari bir martadan qisqa ssenariy yozadi. API kvotasi sarflanishi mumkin. Davom etilsinmi?')&&void probeGateway()}>Sozlangan modellarni sinash</button>
        </div>
        {gatewayCatalog&&<p className="text-xs text-gray-300">{gatewayCatalog.catalog.message} · {gatewayCatalog.configured.length} sozlangan · {gatewayCatalog.catalog.models.length} ro‘yxatda</p>}
        <label className="block text-xs text-gray-300">Ssenariy modeli<select className={field} disabled={!!busy} value={gatewayModel} onChange={e=>selectGatewayModel(e.target.value)}><option value="auto-select">Avtomatik (sozlangan tartib)</option>{[...new Set([...(gatewayCatalog?.configured??[]),...(gatewayCatalog?.configured.includes('auto')&&gatewayCatalog.catalog.state==='ok'?['auto:smart','auto:fast']:[]),...(gatewayModel==='auto-select'?[]:[gatewayModel]),...(gatewayCatalog?.catalog.models??[])])].map(m=><option key={m} value={m}>{m}</option>)}</select></label>
        {gatewayModel!=='auto-select'&&<button className="btn btn-secondary" type="button" disabled={!!busy} onClick={()=>window.confirm('Tanlangan model qisqa sinov matni yozadi. API kvotasi sarflanishi mumkin. Davom etilsinmi?')&&void probeGateway(gatewayModel)}>Tanlangan modelni sinash</button>}
        {activeModel&&<p className="text-xs text-lime-300">So‘nggi javob modeli: {activeModel}</p>}
        {gatewayResults.map(result=><div key={result.model} className="rounded-lg border border-white/10 p-3 space-y-1">
          <div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-white">{result.model}</strong><span className={result.state==='ok'?'text-lime-300 text-xs':'text-red-300 text-xs'}>{result.message} · {(result.ms/1000).toFixed(1)} s</span>{result.actualModel&&result.actualModel!==result.model&&<span className="text-xs text-gray-400">Javob: {result.actualModel}</span>}</div>
          {result.sample&&<><p className="text-sm whitespace-pre-wrap text-gray-200">{result.sample}</p><button type="button" className="btn btn-secondary btn-sm" disabled={!!busy} onClick={()=>selectGatewayModel(result.model)}>Shu modelni ssenariy uchun tanlash</button></>}
        </div>)}
      </div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-gray-300">Animatsiya uslubi<select className={field} value={project.style} disabled={!!busy} onChange={e => patch({ style: e.target.value as HorrorStyle })}><option value="cutout_ink">A: qalin konturli qo‘g‘irchoq (standart)</option><option value="lineless">B: konturlarsiz vektor</option></select></label>
        <label className="text-xs text-gray-300">Format<select className={field} value={project.format} disabled={!!busy} onChange={e => patch({ format: e.target.value as HorrorFormat, idea: project.idea ? { ...project.idea, format: e.target.value as HorrorFormat } : undefined })}><option value="film">Bitta film</option><option value="series">Mini-serial (60–90 s qismlar)</option></select></label>
        {<label className="text-xs text-gray-300">{project.format === 'series' ? 'Serial umumiy davomiyligi (daqiqa)' : 'Davomiyligi (daqiqa)'}<select className={field} value={project.minutes} disabled={!!busy} onChange={e => patch({ minutes: Number(e.target.value) })}>{[1, 3, 5, 7, 10, 20, 30].map(m => <option key={m} value={m}>{m} daqiqa</option>)}</select></label>}
        <div className="text-xs text-gray-300">Ovoz: Piper Norman · inglizcha erkak<label className="block mt-2">Ovoz ritmi<select className={field} value={pacing} disabled={!!busy} onChange={e => { setPacing(e.target.value as PiperPacing); setSample(''); }}><option value="suspense">Tarang: gaplar orasida pauza</option><option value="normal">Oddiy</option></select></label><div><button type="button" className="btn btn-secondary mt-1" disabled={!!busy} onClick={() => void previewVoice()}><Play size={14} /> Piper ovozini sinash</button></div>{sample && <audio controls src={sample} className="mt-2 max-w-full" />}</div>
      </div>
    </section>

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">02 · G‘OYALAR</p>
      <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void getIdeas()}><Spin n="ideas" />{busy !== 'ideas' && <Sparkles size={16} />} 10 ta g‘oya</button>
      {project.ideas.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{project.ideas.map((idea, i) => {
        const sel = project.idea?.title === idea.title;
        return <button key={i} type="button" disabled={!!busy} onClick={() => pickIdea(idea)} className={`rounded-xl border p-3 text-left text-sm ${sel ? 'border-yellow-400 bg-yellow-400/10' : 'border-white/10 bg-black/20 hover:border-white/30'}`}>
          <span className="flex items-center justify-between gap-2"><strong className="text-white">{idea.title}</strong><span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[10px] text-gray-200">{idea.format === 'series' ? 'Serial' : 'Film'}</span></span>
          <span className="mt-1 block text-xs text-lime-300">{SUBGENRE_UZ[idea.subgenre] ?? idea.subgenre}</span>
          <span className="mt-1 block text-gray-300">{idea.hook}</span>
          <span className="mt-1 block text-xs text-gray-500">{idea.twistHint}</span>
        </button>;
      })}</div>}
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-xs text-gray-300">O‘z mavzuingiz<input className={field} value={customTopic} placeholder="Masalan: eski haveli ichidagi yopiq xona" disabled={!!busy} onChange={e => setCustomTopic(e.target.value)} /></label>
        <button type="button" className="btn btn-secondary" disabled={!!busy || !customTopic.trim()} onClick={useCustom}>Shu mavzuni ishlatish</button>
      </div>
      {project.idea && <p className="text-sm text-yellow-200">Tanlandi: <strong>{project.idea.title}</strong></p>}
    </section>

    {project.idea && <section className={section}>
      <p className="text-xs font-bold text-yellow-400">03 · REJA</p>
      <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void makeOutline()}><Spin n="outline" />{busy !== 'outline' && <Wand2 size={16} />} Rejani yaratish</button>
      {project.outline.map((b: HorrorBeat, i) => <div key={i} className="space-y-1">
        <input className={field} value={b.label} onChange={e => patch({ outline: project.outline.map((x, j) => j === i ? { ...x, label: e.target.value } : x) })} />
        <textarea className={`${field} min-h-16`} value={b.text} onChange={e => patch({ outline: project.outline.map((x, j) => j === i ? { ...x, text: e.target.value } : x) })} />
      </div>)}
    </section>}

    {project.idea && <section className={section}>
      <p className="text-xs font-bold text-yellow-400">04 · SSENARIY</p>
      <button type="button" className="btn btn-primary" disabled={!!busy || !project.outline.length} onClick={() => void makeScript()}><Spin n="script" />{busy !== 'script' && <Wand2 size={16} />} Ssenariy yozish / davom ettirish</button>
      <p className="text-xs text-gray-400">Hikoya avval syujet bo‘yicha rejalashtiriladi, so‘ng kichik boblarda yoziladi va takrorlar, uzunlik hamda tugallanganlik tekshiriladi. API limiti qisqa bo‘lsa, ko‘rsatilgan muddat bir marta kutiladi; uzoq limit yoki uzilishda shu loyihada tugallangan boblardan davom eting (AI xizmatini qo‘lda almashtirish ham mumkin). Brauzer xotirasi to‘la bo‘lsa, sahifani yangilamang.</p>
      <textarea className={`${field} min-h-72 font-mono`} value={project.script} disabled={!!busy} onChange={e => patch({ script: e.target.value, captionScript: undefined })} />
      {project.script && <div className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-gray-300">
        <p>So‘zlar: <strong>{lint.words}</strong> · taxminiy davomiylik: <strong>{Math.round(lint.estSeconds)} s</strong></p>
        <ul className="mt-1 space-y-0.5">{lint.issues.map((it, i) => <li key={i} className={it.level === 'error' ? 'text-red-300' : 'text-amber-300'}>{it.level === 'error' ? 'Xato' : 'Ogohlantirish'}: {it.message}</li>)}</ul>
      </div>}
      <p className="text-xs text-gray-500">Ovoz yo‘nalishi: bitta hikoyachi. Piper aktyorlik hissiyotini boshqarmaydi; tarang ritm gaplar orasiga pauza qo‘shadi. Ifodali inson ovozini ham yuklash mumkin.</p>
    </section>}

    {project.script && <section className={section}>
      <p className="text-xs font-bold text-yellow-400">05 · OVOZ</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" disabled={!!busy || audioLoading} onClick={() => void piperVoice()}><Spin n="voice" />{busy !== 'voice' && <Mic size={16} />} Piper orqali ovoz yaratish</button>
        <label className="btn btn-secondary cursor-pointer"><Upload size={16} /> Ovoz faylini yuklash<input type="file" accept=".mp3,.wav,.m4a,audio/*" className="hidden" disabled={!!busy || audioLoading} onChange={e => { void uploadVoice(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label>
      </div>
      <p className="text-xs text-amber-200">Tarang rejim gaplar orasiga pauza qo‘shadi; Piper ovozga haqiqiy qo‘rquv hissi yoki aktyorlik bermaydi. Avval namunani tinglang. Rejimni o‘zgartirish tayyor ovozni o‘zgartirmaydi. Piper inglizcha Norman ovozini shu brauzerda yaratadi; AI Studio va API kaliti kerak emas. Birinchi safar taxminan 63 MB model va qo‘shimcha fayllar yuklanadi; internet, HTTPS va yetarli xotira kerak. Matn qismlarga bo‘linadi, tayyor qismlar saqlanadi. Bekor qilish joriy qism tugagach ishlaydi. Uzun ssenariy ovozi tanlangan davomiylikdan uzun chiqishi mumkin; matn avtomatik kesilmaydi.</p>
      {audioUrl && <audio controls src={audioUrl} className="w-full" />}
      {archivedUrls.length > 0 && <details className="text-xs text-gray-300"><summary>Avvalgi saqlangan ovozlar ({archivedUrls.length})</summary>{archivedUrls.map((url,i) => <div key={url} className="mt-2"><audio controls src={url} className="max-w-full"/><a className="text-yellow-300 underline" href={url} download={`avvalgi-ovoz-${i+1}.${archives[i]?.mimeType.includes('wav') ? 'wav' : archives[i]?.mimeType.includes('mpeg') ? 'mp3' : 'audio'}`}>Avvalgi ovozni yuklab olish</a></div>)}</details>}
      {project.audioDuration ? <p className="text-xs text-gray-400">Ovoz davomiyligi: {Math.round(project.audioDuration)} s</p> : null}
      {!audio && project.audioDuration ? <p className="text-xs text-amber-300">Ovoz xotiradan tiklanmadi — qayta yuklang.</p> : null}
    </section>}

    {audio && <section className={section}>
      <p className="text-xs font-bold text-yellow-400">06 · ANIMATSIYA</p>
      {project.shotsAudioStale && <p className="text-xs text-amber-200">Oldingi kadrlar saqlangan, lekin yangi ovozga moslash uchun kadrlarni qayta yaratish kerak.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void createFrames()}><Spin n="frames" />{busy !== 'frames' && <Film size={16} />} Kadrlarni yaratish</button>
        {ready && <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => void reshuffle()}><RefreshCw size={16} /> Kadrlarni qayta taqsimlash</button>}
        {ready && <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => void rerollCast()}><RefreshCw size={16} /> Boshqa qiyofalar</button>}
      </div>
      {ready && <>
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-300">{project.cast.map(c => <span key={c.id} className="rounded-full border border-white/10 bg-black/30 px-3 py-1">{c.name} · {c.role}</span>)}<span className="text-gray-500">Kadrlar soni: {project.shots.length} · joylar: {new Set(project.shots.map(s=>s.directed?.location??s.room).filter(Boolean)).size}</span></div>
        <HorrorCanvasPreview project={project} audioBytes={audio.bytes} audioMime={audio.mimeType} mouth={mouth} captions={captions} />
      </>}
    </section>}

    {ready && audio && <section className={section}>
      <p className="text-xs font-bold text-yellow-400">07 · EKSPORT</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void exportMp4()}><Spin n="export" />{busy !== 'export' && <Download size={16} />} MP4 yuklab olish</button>
        {busy === 'export' && <button type="button" className="btn btn-secondary" onClick={() => abort.current?.abort()}>Bekor qilish</button>}
        {exportUrl && <a className="btn btn-secondary" href={exportUrl} download={exportName}><Download size={16} /> {exportName}</a>}
      </div>
      {busy === 'export' && <div className="h-2 w-full overflow-hidden rounded bg-white/10"><div className="h-full bg-red-600" style={{ width: `${Math.round(exportPct * 100)}%` }} /></div>}
      <p className="text-xs text-gray-500">Render Chrome/Edge’da brauzerning o‘zida bo‘ladi (suv belgisiz). Oynani yopmang.</p>
    </section>}
  </div>;
}

