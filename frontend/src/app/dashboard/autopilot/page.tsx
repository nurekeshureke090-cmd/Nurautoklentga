'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock3, ExternalLink, Loader2, Monitor, RefreshCw, Trash2, Wifi, WifiOff, XCircle } from 'lucide-react';
import { usePipeline } from '@/context/PipelineContext';
import { useMp4Export } from '@/components/montage/useMp4Export';
import { aiApi, audioApi, imageApi, imageFileUrl, scriptApi, thumbnailApi, uploadApi, videoIdeasApi, youtubeApi, audioFileUrl } from '@/lib/api';
import { getChannelResearch } from '@/lib/youtube/channel-research';
import { getCompetitorResearch } from '@/lib/youtube/marketing-mcp';
import { runFlow, pingExtension, DEFAULT_FLOW_HEADER, DEFAULT_FLOW_BATCH_RULE, flowHeaderForTitle, defaultFlowStyleForNiche, type FlowItem, type FlowMedia } from '@/lib/flow-extension';
import { assembleFlowMasterPrompt } from '@/lib/flow-template-preset';
import { buildFlowResults } from '@/lib/flow-media-results';
import { buildSynchronizedTimeline, measureAudioDuration, scriptSignature } from '@/lib/synchronized-timeline';
import { defaultGeminiVoiceId, geminiStyleForNiche } from '@/lib/gemini-tts';
import { researchNicheId } from '@/lib/research-niche';
import { scriptWithMeasuredAudio } from '@/lib/unified-studio';
import type { AudioLanguageCode, PrivacyStatus, Script, Thumbnail, VideoUploadResponse } from '@/types';

type Repeat = 'once' | 'daily' | 'weekly';
type RunState = { status: 'queued'|'running'|'completed'|'failed'|'needs_attention'; phase: string; message: string; updatedAt: number; triggeredAt?: number; uploadUrl?: string };
type Settings = { durationMinutes: number; language: AudioLanguageCode; shotsPerPart: number; privacyStatus: PrivacyStatus; voice: string; autoUpload: boolean; niche: string };
type Schedule = { id: string; title: string; runAt: number; repeat: Repeat; enabled: boolean; lastTriggeredAt?: number; channelId: string; settings: Settings };
type ExtMessage = { source: string; type: string; requestId?: string; version?: string; schedules?: Schedule[]; schedule?: Schedule; runs?: Record<string, RunState>; scheduleId?: string; run?: RunState; error?: string; uploadUrl?: string };

const PAGE_SOURCE = 'nurauto';
const makeId = () => `ap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
const formatDate = (n: number) => new Date(n).toLocaleString();
const DEFAULT_SETTINGS: Settings = { durationMinutes: 10, language: 'uz', shotsPerPart: 3, privacyStatus: 'private', voice: '', autoUpload: true, niche: 'my_channel' };

async function inspectMp4(blob: Blob, expectedDuration: number): Promise<void> {
  if (blob.type && blob.type !== 'video/mp4') throw new Error('Eksport natijasi MP4 formatida emas.');
  if (blob.size < 100_000) throw new Error('Video fayli juda kichik — render to‘liq tugamagan bo‘lishi mumkin.');
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const video = document.createElement('video');
      const timer = window.setTimeout(() => finish(new Error('MP4 metadata tekshiruvi vaqtida tugamadi.')), 45_000);
      const finish = (error?: Error) => {
        window.clearTimeout(timer);
        video.removeAttribute('src');
        video.load();
        if (error) reject(error); else resolve();
      };
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration) || video.duration <= 0) {
          finish(new Error('MP4 ichida yaroqli video oqimi topilmadi.')); return;
        }
        if (Math.abs(video.duration - expectedDuration) > Math.max(5, expectedDuration * 0.03)) {
          finish(new Error(`Video davomiyligi mos kelmadi: ${video.duration.toFixed(1)} s (kutilgan ${expectedDuration.toFixed(1)} s).`)); return;
        }
        finish();
      };
      video.onerror = () => finish(new Error('MP4 faylini qayta ochib bo‘lmadi.'));
      video.src = url;
      video.load();
    });
  } finally { URL.revokeObjectURL(url); }
}

export default function AutoPilotPage() {
  const { setResearch, setAnalysis, setIdeas, selectIdea, setScript, setThumbnail, setVoiceover, setImage, setVideo, setUpload } = usePipeline();
  const browserExport = useMp4Export();
  const exportVideo = browserExport.start;
  const [connected, setConnected] = useState(false);
  const [version, setVersion] = useState('');
  const [channelId, setChannelId] = useState('');
  const [channelName, setChannelName] = useState('');
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [runs, setRuns] = useState<Record<string, RunState>>({});
  const [title, setTitle] = useState('NurAuto video');
  const [when, setWhen] = useState('');
  const [repeat, setRepeat] = useState<Repeat>('once');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activePhase, setActivePhase] = useState('');
  const [activeSchedule, setActiveSchedule] = useState<string | null>(null);
  const runningRef = useRef(new Set<string>());
  const runsRef = useRef(runs);
  const phaseRef = useRef('');
  useEffect(() => { runsRef.current = runs; }, [runs]);

  const send = useCallback((payload: Record<string, unknown>) => {
    window.postMessage({ source: PAGE_SOURCE, ...payload }, window.location.origin);
  }, []);
  const refresh = useCallback(() => send({ type: 'AUTOPILOT_LIST', requestId: makeId() }), [send]);

  const updateRun = useCallback((scheduleId: string, status: RunState['status'], phase: string, message: string, uploadUrl?: string) => {
    phaseRef.current = phase;
    send({ type: 'AUTOPILOT_RUN_STATUS', scheduleId, status, phase, message, ...(uploadUrl ? { uploadUrl } : {}) });
    setRuns(prev => ({ ...prev, [scheduleId]: { ...(prev[scheduleId] || {}), status, phase, message, updatedAt: Date.now(), ...(uploadUrl ? { uploadUrl } : {}) } }));
    setActivePhase(message);
  }, [send]);

  const runScheduled = useCallback(async (schedule: Schedule, knownRuns: Record<string, RunState> = runsRef.current) => {
    if (!schedule?.id || !schedule.lastTriggeredAt || runningRef.current.has(schedule.id)) return;
    const previous = knownRuns[schedule.id];
    if (previous?.triggeredAt === schedule.lastTriggeredAt && ['completed', 'failed', 'needs_attention'].includes(previous.status)) {
      if (previous.status !== 'completed') setNotice(previous.message || 'AutoPilot xato bilan to‘xtagan. Xavfsiz qayta urinish uchun vazifani qo‘lda qayta ishga tushiring.');
      return;
    }
    if (previous?.status === 'running' && Date.now() - previous.updatedAt < 20 * 60_000) {
      setNotice('Bu jadval vazifasi boshqa AutoPilot oynasida allaqachon ishlayapti.');
      return;
    }
    if (previous?.status === 'running' && ['upload', 'publishing'].includes(previous.phase)) {
      updateRun(schedule.id, 'needs_attention', 'upload', 'Yuklash paytida brauzer uzilgan bo‘lishi mumkin. Takroriy video joylanmasligi uchun YouTube Studio’da tekshiring.');
      return;
    }
    runningRef.current.add(schedule.id);
    setActiveSchedule(schedule.id);
    setError('');
    setNotice('');
    const cfg = { ...DEFAULT_SETTINGS, ...(schedule.settings || {}) };
    const progress = (phase: string, message: string) => updateRun(schedule.id, 'running', phase, message);
    let restoreFocus = false;
    try {
      progress('preflight', 'YouTube kanali, OAuth ruxsati va Chrome worker tekshirilmoqda…');
      const uploadChannel = await youtubeApi.getChannel();
      if (!uploadChannel?.channelId) throw new Error('YouTube upload uchun kanal server OAuth orqali ulanmagan. YouTube bo‘limida kanalni qayta ulang va youtube.upload ruxsatini bering.');
      if (schedule.channelId && uploadChannel.channelId !== schedule.channelId) throw new Error('Jadval yaratilgan YouTube kanali hozirgi ulangan kanaldan farq qiladi. To‘g‘ri kanalni qayta ulang.');
      if (!(await pingExtension(5000))) throw new Error('NurAuto Chrome kengaytmasi topilmadi. Kengaytmani yoqing va AutoPilot sahifasini yangilang.');

      progress('research', cfg.niche === 'my_channel' ? 'O‘z kanalingiz va uning nishasi tahlil qilinmoqda…' : 'Tanlangan nisha bo‘yicha asosiy va o‘xshash kanallar tahlil qilinmoqda…');
      const research = cfg.niche === 'my_channel'
        ? await getChannelResearch()
        : (await getCompetitorResearch(cfg.niche, 30, undefined, 'free')).research;
      if (cfg.niche === 'my_channel' && research.channelId && research.channelId !== uploadChannel.channelId) {
        throw new Error('Tahlil qilinayotgan kanal va upload kanali bir xil emas. YouTube ulanishlarini tekshiring.');
      }
      setResearch(research);

      progress('analysis', 'Kanal nishasi, raqobatchilar va kontent bo‘shliqlari AI bilan tahlil qilinmoqda…');
      const aiResult = await aiApi.analyze(research);
      setAnalysis(aiResult);

      progress('ideas', 'Faqat kanal nishasiga mos yangi mavzular tanlanmoqda…');
      const ideasResult = await videoIdeasApi.generate(research, aiResult.analysis);
      setIdeas(ideasResult);
      const idea = ideasResult.topIdeas?.[0] ?? ideasResult.ideas?.[0];
      if (!idea) throw new Error('Kanal nishasiga mos mavzu topilmadi. Research natijasini tekshiring.');
      selectIdea(idea);

      progress('script', `“${idea.title}” mavzusida ${cfg.durationMinutes} daqiqalik ssenariy yozilmoqda…`);
      const scriptResult = await scriptApi.generate(idea, research, aiResult.analysis, cfg.durationMinutes, cfg.language, {
        onProgress: (done, total) => progress('script', `Ssenariy: ${done}/${total} qism tayyor.`),
      });
      const script: Script = scriptResult.script;
      if (!script?.structure?.length || !script.structure.some(p => (p.audio || p.content || '').trim())) throw new Error('AI yaroqli ssenariy qaytarmadi.');
      setScript(script);
      const words = script.structure.reduce((sum, part) => sum + (part.audio || part.content || '').trim().split(/\s+/).filter(Boolean).length, 0);
      const rate = script.metadata.estimatedWordsPerMinute || 156;
      const ratio = words / (rate * cfg.durationMinutes);
      if (ratio < 0.9 || ratio > 1.1) throw new Error(`Ssenariy maqsaddagi ${cfg.durationMinutes} daqiqadan sezilarli farq qiladi (taxminan ${(words / rate).toFixed(1)} daqiqa). Avtomatik ovoz va nashr to‘xtatildi.`);

      progress('thumbnail', 'Video metadata va muqova konsepsiyasi tayyorlanmoqda…');
      let thumbnail: Thumbnail | null = null;
      try {
        const thumbResult = await thumbnailApi.generate(idea, research, aiResult.analysis);
        thumbnail = thumbResult.thumbnail;
        setThumbnail(thumbnail);
      } catch {
        setThumbnail(null);
      }

      progress('audio', 'Google AI Studio’da ovoz yaratilmoqda…');
      const voiceover = await audioApi.generateVoiceover(script, {
        voice: cfg.voice || defaultGeminiVoiceId(researchNicheId(research.niche)), language: cfg.language, rate: 0, volume: 0, pitch: 0,
      }, (done, total) => progress('audio', `AI Studio ovozi: ${done}/${total} qism tayyor.`), {
        style: geminiStyleForNiche(researchNicheId(research.niche)),
        onStatus: message => progress('audio', message || 'AI Studio ovoz tayyorlamoqda…'),
      });
      setVoiceover(voiceover);
      const measured = await scriptWithMeasuredAudio(script, voiceover, audioFileUrl, measureAudioDuration);
      const voiceSeconds = measured.structure.reduce((sum, part) => sum + (part.durationSeconds ?? 0), 0);
      if (Math.abs(voiceSeconds - cfg.durationMinutes * 60) > cfg.durationMinutes * 6) {
        throw new Error(`Haqiqiy ovoz ${(voiceSeconds / 60).toFixed(1)} daqiqa, maqsad ${cfg.durationMinutes} daqiqa. Kadr yaratish va avtomatik nashr to‘xtatildi.`);
      }

      progress('storyboard', 'Kadr promptlari yaratilmoqda…');
      const { prompts } = await imageApi.getPrompts(script, research, aiResult.analysis, cfg.shotsPerPart);
      if (!prompts.length) throw new Error('Ssenariy uchun Flow promptlari topilmadi.');
      const items: FlowItem[] = prompts.map((p, index) => ({
        id: `${p.partNumber}-${p.shotIndex}`,
        prompt: `#${String(index + 1).padStart(2, '0')} ${p.prompt}`,
        mode: 'image',
        ...(p.beatText ? { beatText: p.beatText } : {}),
      }));
      const flowStyle = defaultFlowStyleForNiche(researchNicheId(research.niche));
      const masterPrompt = assembleFlowMasterPrompt({
        header: flowHeaderForTitle(script.title, DEFAULT_FLOW_HEADER),
        style: flowStyle,
        batchRule: DEFAULT_FLOW_BATCH_RULE,
        scenesText: items.map(item => item.prompt).join('\n\n'),
      });

      progress('flow', `Google Flow’da ${items.length} ta kadr yaratilmoqda…`);
      const received = new Map<string, FlowMedia>();
      const flowJob = runFlow(items, {
        masterPrompt,
        onProgress: p => progress('flow', p.message || `Flow: ${p.current}/${p.total}`),
        onMedia: media => { received.set(media.id, media); },
      });
      const flowResult = await flowJob.promise;
      if (flowResult.cancelled) throw new Error('Flow generatsiyasi bekor qilindi.');
      if (flowResult.errors.length) throw new Error(`Flow ${flowResult.errors.length} ta kadrni yaratolmadi. Qayta urinib ko‘ring.`);
      const missing = items.filter(item => !received.has(item.id));
      if (missing.length) throw new Error(`Flow’dan ${missing.length} ta kadr kelmadi. Hech qanday bo‘sh kadr bilan montaj qilinmadi.`);
      const rawImage = buildFlowResults(items, received, script);
      if (rawImage.totalImages !== items.length) throw new Error('Flow kadrlar soni promptlar soniga mos kelmadi.');
      const image = {
        ...rawImage, sourceKind: 'script' as const, scriptSignature: scriptSignature(script),
        complete: true, orderVerified: true,
      };
      setImage(image);

      progress('quality', 'Ovoz, kadrlar tartibi va davomiyligi tekshirilmoqda…');
      const timeline = await buildSynchronizedTimeline(script, voiceover, image, measureAudioDuration, audioFileUrl, imageFileUrl);
      const audioPartCount = new Set(timeline.audio.map(track => track.part)).size;
      if (timeline.frames.length !== items.length || audioPartCount !== script.structure.length || timeline.durationSec < 10) {
        throw new Error('Montaj oldidan sifat nazorati o‘tmadi: audio/kadrlar soni yoki davomiyligi mos emas.');
      }

      progress('render', 'Remotion orqali 1080p MP4 montaj qilinmoqda…');
      restoreFocus = true;
      send({ type: 'AUTOPILOT_FOCUS', scheduleId: schedule.id });
      await new Promise(resolve => window.setTimeout(resolve, 800));
      const rendered = await exportVideo({
        frames: timeline.frames, audioTracks: timeline.audio, fps: 30,
        aspectRatio: '16:9', width: 1920, height: 1080, title: script.title, subtitles: true,
      });
      if (!rendered?.blob) throw new Error('Remotion MP4 renderini yakunlay olmadi. Brauzer imkoniyatlari yoki xotirani tekshiring.');
      await inspectMp4(rendered.blob, timeline.durationSec);
      const videoUrl = URL.createObjectURL(rendered.blob);
      setVideo({
        scriptSignature: scriptSignature(script), videoPath: '', videoUrl, size: rendered.blob.size,
        duration: timeline.durationSec, parts: script.structure.length, shots: timeline.frames.length,
        resolution: '1920x1080', generatedAt: new Date().toISOString(),
      });

      if (!cfg.autoUpload) {
        progress('completed', 'Video tayyor va sifat nazoratidan o‘tdi. Avtomatik upload o‘chirilgan.');
        updateRun(schedule.id, 'completed', 'completed', 'Video tayyor; upload sozlamada o‘chirilgan.');
        return;
      }

      progress('upload', 'Video YouTube’ga maxfiy (private) yoki tanlangan ko‘rinishda yuklanmoqda…');
      const description = script.structure.map(part => (part.audio || part.content || '').trim()).filter(Boolean).join('\n\n').slice(0, 4800);
      const file = new File([rendered.blob], rendered.fileName || 'nurauto-autopilot.mp4', { type: 'video/mp4' });
      const uploaded = await uploadApi.upload(file, {
        title: script.title.slice(0, 100), description, privacyStatus: cfg.privacyStatus,
        tags: idea.searchKeywords?.slice(0, 12),
      }, info => progress('upload', `YouTube upload: ${info.percent.toFixed(1)}% · ${info.phase}`));
      setUpload(uploaded as VideoUploadResponse);
      if (uploaded.id && thumbnail?.imageUrl) {
        try { await youtubeApi.setThumbnail(uploaded.id, thumbnail.imageUrl); } catch { /* video upload remains successful */ }
      }
      updateRun(schedule.id, 'completed', 'completed', 'Video montaj qilindi, sifat nazoratidan o‘tdi va YouTube’ga yuklandi.', uploaded.url);
      setNotice(`Tayyor: ${uploaded.title}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'AutoPilot xatosi.';
      const currentPhase = phaseRef.current;
      const status: RunState['status'] = ['upload', 'publishing'].includes(currentPhase) ? 'needs_attention' : 'failed';
      updateRun(schedule.id, status, currentPhase || 'failed', message);
      setError(message);
    } finally {
      if (restoreFocus) send({ type: 'AUTOPILOT_RESTORE_FOCUS', scheduleId: schedule.id });
      runningRef.current.delete(schedule.id);
      setActiveSchedule(null);
    }
  }, [setResearch, setAnalysis, setIdeas, selectIdea, setScript, setThumbnail, setVoiceover, setImage, setVideo, setUpload, exportVideo, updateRun, send]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<ExtMessage>) => {
      if (event.source !== window || event.data?.source !== 'nurauto-ext') return;
      const msg = event.data;
      if (msg.type === 'READY' || msg.type === 'PONG') {
        setConnected(true);
        if (msg.version) setVersion(msg.version);
        refresh();
      }
      if (msg.type === 'DISCONNECTED') setConnected(false);
      if (msg.type === 'AUTOPILOT_LIST_RESULT' || msg.type === 'AUTOPILOT_SAVED') {
        const list = msg.schedules || [];
        const runList = msg.runs || {};
        setSchedules(list);
        setRuns(runList);
        const scheduledId = new URLSearchParams(window.location.search).get('scheduled');
        const due = scheduledId ? list.find(item => item.id === scheduledId) : undefined;
        if (due?.lastTriggeredAt) void runScheduled(due, runList);
      }
      if (msg.type === 'AUTOPILOT_RUN_UPDATED' && msg.scheduleId && msg.run) setRuns(prev => ({ ...prev, [msg.scheduleId!]: msg.run! }));
      if (msg.type === 'AUTOPILOT_ERROR') setError(msg.error || 'AutoPilot xatosi');
      if (msg.type === 'AUTOPILOT_DUE') {
        setNotice(`Jadval vaqti keldi: ${msg.schedule?.title || 'video'}. Vazifa holati olinmoqda…`);
        refresh();
      }
    };
    window.addEventListener('message', onMessage);
    send({ type: 'PING' });
    refresh();
    youtubeApi.getChannel().then(channel => { setChannelId(channel.channelId); setChannelName(channel.channelName); }).catch(() => { setChannelId(''); setChannelName(''); });
    return () => window.removeEventListener('message', onMessage);
  }, [refresh, runScheduled, send]);

  useEffect(() => {
    if (!activeSchedule || !browserExport.state.message) return;
    if (browserExport.state.stage === 'rendering' || browserExport.state.stage === 'encoding') {
      const percent = Math.round(browserExport.state.progress * 100);
      if (percent % 10 === 0) updateRun(activeSchedule, 'running', 'render', `Remotion render: ${percent}%`);
    }
  }, [activeSchedule, browserExport.state.progress, browserExport.state.stage, browserExport.state.message, updateRun]);

  const sorted = useMemo(() => [...schedules].sort((a,b) => a.runAt-b.runAt), [schedules]);
  const save = () => {
    setError(''); setNotice('');
    const runAt = new Date(when).getTime();
    if (!channelId) { setError('Avval YouTube bo‘limida upload ruxsati bilan kanalni ulang.'); return; }
    if (!Number.isFinite(runAt) || runAt <= Date.now() + 30_000) { setError('Boshlanish vaqtini kamida 30 soniya keyinga belgilang.'); return; }
    send({ type: 'AUTOPILOT_SAVE', requestId: makeId(), schedule: { id: makeId(), title, runAt, repeat, channelId, settings } });
  };
  const remove = (id: string) => send({ type: 'AUTOPILOT_DELETE', requestId: makeId(), id });
  const retry = (id: string) => { setError(''); setNotice('Qayta ishga tushirish so‘rovi yuborildi…'); send({ type: 'AUTOPILOT_RETRY', scheduleId: id }); };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-300">LOCAL CHROME WORKER</p>
          <h1 className="mt-2 text-3xl font-black text-white">AutoPilot</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">Kanalni o‘rganadi, mos mavzu tanlaydi, Flow va AI Studio’da media yaratadi, Remotion’da montaj qiladi, MP4’ni tekshiradi va YouTube’ga yuklaydi.</p>
        </div>
        <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${connected ? 'border-emerald-400/20 text-emerald-300' : 'border-amber-400/20 text-amber-300'}`}>
          {connected ? <Wifi size={15}/> : <WifiOff size={15}/>}
          {connected ? `Worker ulangan · v${version}` : 'Chrome kengaytmasi ulanmagan'}
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex items-center gap-2 text-white"><CalendarClock size={18}/><h2 className="font-bold">Avtomatik video jadvali</h2></div>
        <p className="text-xs text-[var(--text-secondary)]">YouTube kanali: <strong className="text-white">{channelName || 'Ulanmagan — YouTube bo‘limida ulang'}</strong></p>
        <label className="block text-xs text-[var(--text-secondary)]">Jadval nomi
          <input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white"/>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-[var(--text-secondary)]">Boshlanish vaqti
            <input type="datetime-local" value={when} onChange={e=>setWhen(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white"/>
          </label>
          <label className="block text-xs text-[var(--text-secondary)]">Takrorlanish
            <select value={repeat} onChange={e=>setRepeat(e.target.value as Repeat)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white">
              <option value="once">Bir marta</option><option value="daily">Har kuni</option><option value="weekly">Har hafta</option>
            </select>
          </label>
          <label className="block text-xs text-[var(--text-secondary)]">Kontent nishasi
            <select value={settings.niche} onChange={e=>setSettings(s=>({...s,niche:e.target.value}))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white">
              <option value="my_channel">O‘z kanalimga mos (avtomatik tahlil)</option>
              <option value="vault_verse">2D Animation — 3 ta asosiy kanal</option>
              <option value="history">Uncover History</option>
              <option value="entire_history">Full History Documentaries</option>
              <option value="horror">Horror Stories</option>
              <option value="horror_espanol">Horror Español</option>
              <option value="roblox">Roblox Gaming</option>
              <option value="war_stories">War Stories</option>
              <option value="alien_dance">Alien Dance (Kids)</option>
            </select>
          </label>
          <label className="block text-xs text-[var(--text-secondary)]">Video davomiyligi
            <select value={settings.durationMinutes} onChange={e=>setSettings(s=>({...s,durationMinutes:Number(e.target.value)}))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white">
              {[5,10,15,20,30,45,60].map(n=><option key={n} value={n}>{n} daqiqa</option>)}
            </select>
          </label>
          <label className="block text-xs text-[var(--text-secondary)]">Ssenariy tili
            <select value={settings.language} onChange={e=>setSettings(s=>({...s,language:e.target.value as AudioLanguageCode}))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white">
              <option value="uz">O‘zbekcha</option><option value="ru">Русский</option><option value="en">English</option><option value="es">Español</option>
            </select>
          </label>
          <label className="block text-xs text-[var(--text-secondary)]">Har bir qism uchun kadrlar
            <select value={settings.shotsPerPart} onChange={e=>setSettings(s=>({...s,shotsPerPart:Number(e.target.value)}))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white">
              {[2,3,4,5,6].map(n=><option key={n} value={n}>{n} ta kadr</option>)}
            </select>
          </label>
          <label className="block text-xs text-[var(--text-secondary)]">YouTube ko‘rinishi
            <select value={settings.privacyStatus} onChange={e=>setSettings(s=>({...s,privacyStatus:e.target.value as PrivacyStatus}))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white">
              <option value="private">Private — maxfiy</option><option value="unlisted">Unlisted — havola bilan</option><option value="public">Public — hammaga</option>
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm text-white"><input type="checkbox" checked={settings.autoUpload} onChange={e=>setSettings(s=>({...s,autoUpload:e.target.checked}))}/> Video tayyor bo‘lgach YouTube’ga avtomatik yuklash</label>
        <button disabled={!connected || !channelId || !!activeSchedule} onClick={save} className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-40">Jadvalni saqlash</button>
        {error && <p className="rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-3 text-sm text-cyan-200">{notice}</p>}
        {activeSchedule && <div className="flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-3 text-sm text-cyan-200"><Loader2 size={16} className="animate-spin"/>{activePhase || 'AutoPilot ishlamoqda…'}</div>}
        {browserExport.state.stage === 'rendering' || browserExport.state.stage === 'encoding' ? <p className="text-xs text-[var(--text-tertiary)]">Montaj: {Math.round(browserExport.state.progress*100)}% · {browserExport.state.renderedFrames}/{browserExport.state.totalFrames} kadr</p> : null}
      </div>

      <div className="card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-white">Rejalashtirilgan vazifalar</h2>
          <button onClick={refresh} className="btn btn-ghost btn-sm"><RefreshCw size={14}/> Yangilash</button>
        </div>
        {!connected && <p className="text-sm text-amber-300">Chrome kengaytmasini yoqing va sahifani qayta yuklang.</p>}
        {sorted.length === 0 ? <p className="text-sm text-[var(--text-tertiary)]">Hozircha jadval yo‘q.</p> : sorted.map(item => {
          const run = runs[item.id];
          return <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[.07] p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{item.title}</p>
              <p className="mt-1 flex items-center gap-2 text-xs text-[var(--text-tertiary)]"><Clock3 size={13}/>{formatDate(item.runAt)} · {item.repeat === 'once' ? 'Bir marta' : item.repeat === 'daily' ? 'Har kuni' : 'Har hafta'}</p>
              {run && <p className="mt-1 text-xs text-[var(--text-secondary)]">{run.status === 'completed' ? <CheckCircle2 size={13} className="mr-1 inline text-emerald-300"/> : run.status === 'failed' || run.status === 'needs_attention' ? <XCircle size={13} className="mr-1 inline text-red-300"/> : <Loader2 size={13} className="mr-1 inline"/>}{run.message}</p>}
              {run?.uploadUrl && <a href={run.uploadUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-cyan-300">YouTube videosini ochish <ExternalLink size={12}/></a>}
            </div>
            <div className="flex items-center gap-2">
              {run?.status === 'failed' && <button onClick={()=>retry(item.id)} className="btn btn-secondary btn-sm">Qayta ishga tushirish</button>}
              <div className="flex items-center gap-2">
              {run?.status === 'failed' && <button onClick={()=>retry(item.id)} className="btn btn-secondary btn-sm">Qayta ishga tushirish</button>}
              <button onClick={()=>remove(item.id)} className="btn btn-ghost btn-sm text-red-300"><Trash2 size={14}/> O‘chirish</button>
            </div>
            </div>
          </div>;
        })}
      </div>

      <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-100">
        <div className="flex items-center gap-2 font-bold"><Monitor size={16}/> Ishlash shartlari</div>
        <p className="mt-2 text-xs leading-5">Kompyuter, Chrome va internet yoqilgan bo‘lishi kerak. Flow va AI Studio’da Google hisobingizga kirilgan bo‘lsin. YouTube upload uchun YouTube bo‘limida server OAuth orqali kanal ulangan bo‘lishi shart. CAPTCHA, qayta kirish yoki Google rozilik so‘rasa, avtomatlashtirish to‘xtab sizdan aralashuv kutadi. Upload xatosidan keyin takroriy video joylanmasligi uchun YouTube Studio’da holatni tekshiring.</p>
      </div>
    </div>
  );
}
