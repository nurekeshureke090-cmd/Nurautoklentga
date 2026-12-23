'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Film, Ghost, Loader2, Mic, Play, RefreshCw, Sparkles, Upload, Wand2 } from 'lucide-react';
import { GEMINI_VOICES, bytesToDataUrl, geminiStyleForNiche } from '@/lib/gemini-tts';
import { aiStudioBridgeMessage, aiStudioBridgeReady, aiStudioSpeak, audioDurationSec } from '@/lib/aistudio-tts';
import { pingExtension } from '@/lib/flow-extension';
import type { CaptionWord, HorrorBeat, HorrorFormat, HorrorIdea, HorrorLanguage, HorrorProject, HorrorStyle, HorrorSubgenre } from '@/lib/horror2d/types';
import { generateHorrorIdeas, generateHorrorScript, generateOutline, scriptForVoice } from '@/lib/horror2d/ai';
import { createHorrorTextAI, type HorrorAiMode } from '@/lib/horror2d/text-ai';
import { lintHorrorScript } from '@/lib/horror2d/script-lint';
import { buildStoryboard, planCast, sentenceTimings } from '@/lib/horror2d/storyboard';
import { generateUniqueCast } from '@/lib/horror2d/cast';
import { analyzeVoice } from '@/lib/horror2d/lipsync';
import { buildCaptionWords } from '@/lib/horror2d/render';
import { exportHorrorMp4, type ExportProgress } from '@/lib/horror2d/export';
import { concatAudioToWav, splitIntoChunks } from '@/lib/horror2d/audio';
import { loadAudio, saveAudio } from '@/lib/horror2d/store';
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
  const [voice, setVoice] = useState('Algenib');
  const [aiMode, setAiMode] = useState<HorrorAiMode>('server');
  const [customTopic, setCustomTopic] = useState('');
  const [bridge, setBridge] = useState(false);
  const [audio, setAudio] = useState<{ bytes: Uint8Array; mimeType: string } | null>(null);
  const [mouth, setMouth] = useState<Float32Array | null>(null);
  const [captions, setCaptions] = useState<CaptionWord[] | null>(null);
  const [busy, setBusy] = useState('');
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [exportUrl, setExportUrl] = useState('');
  const [exportName, setExportName] = useState('');
  const [exportPct, setExportPct] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const patch = useCallback((p: Partial<HorrorProject>) => setProject(cur => ({ ...cur, ...p })), []);

  useEffect(() => {
    void pingExtension(2500).then(() => setBridge(aiStudioBridgeReady()));
    const last = readProjects()[0];
    if (last) {
      setProject(last);
      void loadAudio(last.id).then(a => { if (a) { setAudio(a); void analyzeVoice(a.bytes).then(v => setMouth(v.mouth)).catch(() => undefined); } });
    }
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) writeProject(project); }, [project, loaded]);
  useEffect(() => () => { if (exportUrl) URL.revokeObjectURL(exportUrl); }, [exportUrl]);

  const projectLanguage = 'en' as const;
  const lint = useMemo(() => lintHorrorScript(project.script, project.minutes, projectLanguage), [project.script, project.format, project.minutes, projectLanguage]);
  const audioUrl = useMemo(() => audio ? URL.createObjectURL(new Blob([audio.bytes.slice().buffer as ArrayBuffer], { type: audio.mimeType })) : '', [audio]);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  const run = async (name: string, fn: (signal: AbortSignal) => Promise<void>) => {
    if (busy) return;
    const c = new AbortController(); abort.current = c;
    setBusy(name); setError(''); setStage('');
    try { await fn(c.signal); }
    catch (e) { if (c.signal.aborted) setStage('Bekor qilindi.'); else setError(e instanceof Error ? e.message : 'Xatolik yuz berdi.'); }
    finally { if (abort.current === c) abort.current = null; setBusy(''); }
  };

  const minutesFor = () => project.minutes;

  const textAI = () => createHorrorTextAI(aiMode, setStage);
  const confirmTextAI = () => aiMode !== 'server' || window.confirm('Mavzu, reja yoki ssenariy Server AI xizmatiga yuboriladi. 2D’dagi kabi sozlangan AI ishlamasa, server Groq, boshqa sozlangan xizmat yoki Pollinations zaxirasini ishlatishi mumkin. Kvota yoki xarajat bo‘lishi mumkin. Davom etilsinmi?');
  const getIdeas = () => { if (confirmTextAI()) return run('ideas', async (s) => { patch({ ideas: await generateHorrorIdeas(projectLanguage, textAI(), s) }); }); };
  const pickIdea = (idea: HorrorIdea) => patch({ idea: { ...idea, format: project.format }, outline: [], script: '', captionScript: undefined, cast: [], shots: [] });
  const useCustom = () => {
    const t = customTopic.trim(); if (!t) return;
    pickIdea({ subgenre: 'family_secret', format: project.format, title: t.slice(0, 60), hook: t, twistHint: '' });
  };
  const makeOutline = () => project.idea && confirmTextAI() && run('outline', async (s) => { patch({ outline: await generateOutline(project.idea!, project.format, project.minutes, projectLanguage, textAI(), s) }); });
  const makeScript = () => project.idea && confirmTextAI() && run('script', async (s) => {
    const script = await generateHorrorScript(project.idea!, project.outline, minutesFor(), projectLanguage, textAI(), s);
    patch({ script, captionScript: undefined, shots: [] });
  });

  const setVoiceAudio = async (bytes: Uint8Array, mimeType: string) => {
    const a = await analyzeVoice(bytes);
    setAudio({ bytes, mimeType }); setMouth(a.mouth);
    patch({ audioDuration: a.duration, shots: [] }); setCaptions(null);
    void saveAudio(project.id, { bytes, mimeType });
  };

  const aiVoice = () => run('voice', async (signal) => {
    if (!aiStudioBridgeReady()) throw new Error(aiStudioBridgeMessage());
    const chunks = splitIntoChunks(scriptForVoice(project.script), 900);
    if (!chunks.length) throw new Error('Avval ssenariy yarating.');
    const got = await aiStudioSpeak(chunks.map((t, i) => ({ id: String(i), text: t })), {
      voice, style: geminiStyleForNiche('horror'), signal, onProgress: (m, d, t) => setStage(`AI Studio ovozi: ${m} (${d}/${t})`),
    });
    const ordered = chunks.map((_, i) => got.find(g => g.id === String(i))?.bytes).filter((b): b is Uint8Array => !!b);
    if (ordered.length !== chunks.length) throw new Error('Ba’zi ovoz bo‘laklari kelmadi. Qayta urinib ko‘ring.');
    setStage('Ovoz bo‘laklari birlashtirilmoqda…');
    const wav = await concatAudioToWav(ordered);
    await setVoiceAudio(wav.bytes, 'audio/wav');
    setStage(`Ovoz tayyor: ${Math.round(wav.duration)} s.`);
  });

  const previewVoice = () => run('sample', async (signal) => {
    const [a] = await aiStudioSpeak([{ id: 's', text: 'Raat ke do baje, ghar ki ghanti apne aap baj uthi.' }], { voice, style: geminiStyleForNiche('horror'), signal });
    if (a) new Audio(bytesToDataUrl(a.bytes, a.mimeType)).play().catch(() => undefined);
  });

  const uploadVoice = (f: File | null) => f && run('upload', async () => {
    const bytes = new Uint8Array(await f.arrayBuffer());
    await setVoiceAudio(bytes, f.type || 'audio/mpeg');
    setStage(`Ovoz yuklandi: ${f.name}`);
  });

  const buildShots = async (seed: string, cast: HorrorProject['cast'], captionScript: string, signal?: AbortSignal) => {
    const dur = project.audioDuration ?? (audio ? await audioDurationSec(audio.bytes, audio.mimeType) : 0);
    if (!(dur > 0)) throw new Error('Avval ovoz yarating yoki yuklang.');
    const shots = buildStoryboard(project.script, dur, cast, { style: project.style, seed, language: projectLanguage });
    const words = sentenceTimings(captionScript, dur).flatMap(t => buildCaptionWords(t.text, t.start, t.end, DANGER_WORDS));
    void signal;
    setCaptions(words);
    patch({ shots, cast, captionScript, audioDuration: dur });
  };

  const createFrames = () => confirmTextAI() && run('frames', async (signal) => {
    if (!project.idea) throw new Error('Avval g‘oyani tanlang.');
    setStage('Qahramonlar rejalashtirilmoqda…');
    const seeds = await planCast(project.idea, project.script, projectLanguage, textAI(), signal);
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
    const blob = await exportHorrorMp4(project, audio, captions, (p: ExportProgress) => { setExportPct(p.progress); setStage(p.message); }, signal);
    setExportUrl(URL.createObjectURL(blob)); setExportName(`${slug(project.idea?.title ?? '')}.mp4`);
    setStage(`MP4 tayyor (${(blob.size / 1048576).toFixed(1)} MB).`);
  });

  const Spin = ({ n }: { n: string }) => busy === n ? <Loader2 className="animate-spin" size={16} /> : null;
  const ready = project.shots.length > 0;

  return <div className="mx-auto max-w-5xl space-y-6 pb-16">
    <header>
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white"><Ghost /> Qo‘rqinchli 2D studiya</h1>
      <p className="mt-1 text-sm text-gray-400">Videolar kod bilan chiziladi: 2D qo‘g‘irchoq animatsiya, AI rasmlardan slayd-shou emas. Monetizatsiya uchun xavfsiz, hech qanday suv belgisi yo‘q. Hammasi brauzeringizda bajariladi.</p>
    </header>
    <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-100"><Link className="font-semibold underline" href="/dashboard/horror/reference">Yangi reference Horror Story jarayonini ochish →</Link><p className="mt-1 text-xs">Alohida ish: mavzu, ssenariy va ovoz bosqichlari. Namunaga mos animatsiya hali tayyor emas; mavjud loyihalar o‘zgarmaydi.</p></div>
    {error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    {busy && <div className="flex items-center gap-3 text-sm text-yellow-200"><Loader2 className="animate-spin" size={16} />{stage || 'Ishlanmoqda…'}<button type="button" className="btn btn-secondary" onClick={() => abort.current?.abort()}>Bekor qilish</button></div>}
    {!busy && stage && <p role="status" className="text-sm text-yellow-200">{stage}</p>}

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">01 · SOZLASH</p>
      <label className="block text-xs text-gray-300">Hikoya uchun AI<select className={field} value={aiMode} disabled={!!busy} onChange={e => setAiMode(e.target.value as HorrorAiMode)}><option value="server">Server AI (2D serveridagi zaxiralar bilan)</option><option value="local">WebLLM — brauzerda (tajriba)</option></select></label>
      <p className="text-xs text-gray-400">{aiMode === 'local' ? 'WebLLM mos GPU va WebGPU talab qiladi. Model birinchi marta yuklanadi; uzoq ssenariylar to‘liq chiqmasligi mumkin. Server AI’ga avtomatik o‘tilmaydi.' : 'Server AI 2D serveridagi kabi zaxiralardan foydalanadi: mavzu va ssenariy serverga yuboriladi, kerak bo‘lsa Groq, boshqa sozlangan xizmat yoki Pollinations zaxirasi ishlatilishi mumkin. Xizmat ishlashi kafolatlanmaydi.'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-gray-300">Animatsiya uslubi<select className={field} value={project.style} disabled={!!busy} onChange={e => patch({ style: e.target.value as HorrorStyle })}><option value="cutout_ink">A: qalin konturli qo‘g‘irchoq (standart)</option><option value="lineless">B: konturlarsiz vektor</option></select></label>
        <label className="text-xs text-gray-300">Format<select className={field} value={project.format} disabled={!!busy} onChange={e => patch({ format: e.target.value as HorrorFormat, idea: project.idea ? { ...project.idea, format: e.target.value as HorrorFormat } : undefined })}><option value="film">Bitta film</option><option value="series">Mini-serial (60–90 s qismlar)</option></select></label>
        {<label className="text-xs text-gray-300">{project.format === 'series' ? 'Serial umumiy davomiyligi (daqiqa)' : 'Davomiyligi (daqiqa)'}<select className={field} value={project.minutes} disabled={!!busy} onChange={e => patch({ minutes: Number(e.target.value) })}>{[3, 5, 7, 10].map(m => <option key={m} value={m}>{m} daqiqa</option>)}</select></label>}
        <label className="text-xs text-gray-300">AI Studio ovozi<div className="flex gap-2"><select className={field} value={voice} disabled={!!busy} onChange={e => setVoice(e.target.value)}>{GEMINI_VOICES.map(v => <option key={v.name} value={v.name}>{v.name} — {v.gender === 'Male' ? 'erkak' : 'ayol'}, {v.tone.toLowerCase()}</option>)}</select><button type="button" className="btn btn-secondary mt-1 shrink-0" disabled={!!busy || !bridge} onClick={() => void previewVoice()} title="Ovozni eshitish"><Play size={14} /></button></div></label>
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
      <button type="button" className="btn btn-primary" disabled={!!busy || !project.outline.length} onClick={() => void makeScript()}><Spin n="script" />{busy !== 'script' && <Wand2 size={16} />} Ssenariy yozish</button>
      <textarea className={`${field} min-h-72 font-mono`} value={project.script} onChange={e => patch({ script: e.target.value, captionScript: undefined })} />
      {project.script && <div className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-gray-300">
        <p>So‘zlar: <strong>{lint.words}</strong> · taxminiy davomiylik: <strong>{Math.round(lint.estSeconds)} s</strong></p>
        <ul className="mt-1 space-y-0.5">{lint.issues.map((it, i) => <li key={i} className={it.level === 'error' ? 'text-red-300' : 'text-amber-300'}>{it.level === 'error' ? 'Xato' : 'Ogohlantirish'}: {it.message}</li>)}</ul>
      </div>}
      <p className="text-xs text-gray-500">Ovoz yo‘nalishi: bitta hikoyachi, sekin va past ovoz, to‘xtamlar bilan; qavs ichidagi teglar yo‘q. Haqiqiy inson/studiya ovozi eng yaxshi natija beradi.</p>
    </section>}

    {project.script && <section className={section}>
      <p className="text-xs font-bold text-yellow-400">05 · OVOZ</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void aiVoice()}><Spin n="voice" />{busy !== 'voice' && <Mic size={16} />} AI Studio orqali ovoz</button>
        <label className="btn btn-secondary cursor-pointer"><Upload size={16} /> Ovoz faylini yuklash<input type="file" accept=".mp3,.wav,.m4a,audio/*" className="hidden" disabled={!!busy} onChange={e => { void uploadVoice(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label>
      </div>
      {!bridge && <p className="text-xs text-amber-300">AI Studio ovozi uchun NurAuto Chrome kengaytmasi va aistudio.google.com ga kirgan Google hisobi kerak. Kengaytmasiz ovoz faylini yuklang.</p>}
      {audioUrl && <audio controls src={audioUrl} className="w-full" />}
      {project.audioDuration ? <p className="text-xs text-gray-400">Ovoz davomiyligi: {Math.round(project.audioDuration)} s</p> : null}
      {!audio && project.audioDuration ? <p className="text-xs text-amber-300">Ovoz xotiradan tiklanmadi — qayta yuklang.</p> : null}
    </section>}

    {audio && <section className={section}>
      <p className="text-xs font-bold text-yellow-400">06 · ANIMATSIYA</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void createFrames()}><Spin n="frames" />{busy !== 'frames' && <Film size={16} />} Kadrlarni yaratish</button>
        {ready && <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => void reshuffle()}><RefreshCw size={16} /> Kadrlarni qayta taqsimlash</button>}
        {ready && <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => void rerollCast()}><RefreshCw size={16} /> Boshqa qiyofalar</button>}
      </div>
      {ready && <>
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-300">{project.cast.map(c => <span key={c.id} className="rounded-full border border-white/10 bg-black/30 px-3 py-1">{c.name} · {c.role}</span>)}<span className="text-gray-500">Kadrlar soni: {project.shots.length}</span></div>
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
