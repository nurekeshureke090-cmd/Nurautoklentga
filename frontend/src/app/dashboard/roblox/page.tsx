'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { Player } from '@remotion/player';
import { canRenderMediaOnWeb, renderMediaOnWeb } from '@remotion/web-renderer';
import { Download, Gamepad2, Loader2, Mic, Play, Scissors, Upload, Wand2 } from 'lucide-react';
import { GEMINI_VOICES, bytesToDataUrl } from '@/lib/gemini-tts';
import { AISTUDIO_BRIDGE_VERSION, aiStudioBridgeMessage, aiStudioBridgeReady, aiStudioSpeak, audioDurationSec } from '@/lib/aistudio-tts';
import { CHROME_BRIDGE_ZIP, pingExtension } from '@/lib/flow-extension';
import { analyzeGameplay, type VideoAnalysis } from '@/lib/roblox/analyze-video';
import { detectAndTranscribe, writeCommentary } from '@/lib/roblox/ai';
import { buildEditPlan, captionChunks, groupCommentary, placeCommentary, type EditPlan, type Highlight, type SpeechSegment } from '@/lib/roblox/edit-plan';
import { synth, toWav, SFX_RATE } from '@/lib/roblox/sfx';
import type { SfxName } from '@/lib/roblox/edit-plan';
import { listRobloxWorks, loadRobloxWork, recordingPlanOf, saveRobloxWork, type RobloxWork } from '@/lib/roblox/work';
import { RobloxComposition, ROBLOX_FPS, robloxSize, type RobloxCompositionProps, type RobloxVoiceTrack } from '@/components/roblox/RobloxComposition';
import { formatMp4Error } from '@/lib/mp4-export-diagnostics';

const section = 'rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6 space-y-3';
const field = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
const fmt = (n: number) => new Intl.NumberFormat('en-US').format(n);
const ExportComponent = RobloxComposition as unknown as ComponentType<Record<string, unknown>>;

interface Result {
  plan: EditPlan;
  voices: RobloxVoiceTrack[];
  keptVoice: boolean;
  note: string[];
}

export default function RobloxPage() {
  const [bridge, setBridge] = useState(false);
  const [work, setWork] = useState<RobloxWork | null>(null);
  const [works, setWorks] = useState<RobloxWork[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState('');
  const [analysis, setAnalysis] = useState<VideoAnalysis | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [showTitle, setShowTitle] = useState(true);
  const [showSubscribe, setShowSubscribe] = useState(true);
  const [memes, setMemes] = useState(true);
  const [exportUrl, setExportUrl] = useState('');
  const [exportName, setExportName] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    void pingExtension(2500).then(() => setBridge(aiStudioBridgeReady()));
    const list = listRobloxWorks();
    setWorks(list);
    const id = new URLSearchParams(window.location.search).get('work');
    setWork((id && loadRobloxWork(id)) || list[0] || null);
  }, []);
  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl); }, [fileUrl]);
  useEffect(() => () => { if (exportUrl) URL.revokeObjectURL(exportUrl); }, [exportUrl]);

  const update = useCallback((patch: Partial<RobloxWork>) => {
    setWork((w) => { if (!w) return w; const next = { ...w, ...patch }; saveRobloxWork(next); return next; });
  }, []);

  const pickFile = (f: File | null) => {
    setFile(f); setAnalysis(null); setResult(null); setError(''); setExportUrl('');
    setFileUrl(f ? URL.createObjectURL(f) : '');
  };

  const previewVoice = async () => {
    if (!work) return;
    setError(''); setStage('Google AI Studio’da ovoz namunasi tayyorlanmoqda (yangi tab ochiladi)…');
    try {
      const sample = work.language === 'uz' ? "Voy-voy, qarang buni! Hozir men bu obbyni bir urinishda o'taman... yo'q, yo'q, yiqildim!" : work.language === 'ru' ? 'Так, так, смотрите! Сейчас я пройду этот обби с первой попытки... нет, нет, упал!' : work.language === 'es' ? '¡Mira esto! Ahora paso este obby a la primera... ¡no, no, me caí!' : "Okay okay, watch this! I'm gonna beat this obby first try... no no no, I fell!";
      const [a] = await aiStudioSpeak([{ id: 'demo', text: sample }], { voice: work.voice, style: 'gamer' });
      if (!a) throw new Error('AI Studio ovoz bermadi.');
      new Audio(bytesToDataUrl(a.bytes, a.mimeType)).play().catch(() => undefined);
      setStage(`Ovoz namunasi: ${work.voice}${a.voiceSelected ? '' : ' (ovozni AI Studio’da tanlab bo‘lmadi — u yerdagi ovoz ishlatildi)'}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Ovoz ishlamadi.'); setStage(''); }
  };

  const autoEdit = async () => {
    if (!work || !file || busy) return;
    if (work.voiceMode === 'generate' && !aiStudioBridgeReady()) { setError(aiStudioBridgeMessage()); return; }
    const controller = new AbortController();
    abort.current?.abort(); abort.current = controller;
    setBusy(true); setError(''); setResult(null); setExportUrl('');
    const notes: string[] = [];
    try {
      let a = analysis;
      if (!a) {
        a = await analyzeGameplay(file, (msg, r) => setStage(`${msg} ${Math.round(r * 100)}%`), controller.signal);
        setAnalysis(a);
      }
      let speech: SpeechSegment[] = [];
      let keepVoice = work.voiceMode === 'keep';
      if (a.pcm16k && work.voiceMode !== 'generate') {
        try {
          const heard = await detectAndTranscribe(a.pcm16k, a.durationSec, work.language, setStage, controller.signal);
          if (heard.hasCommentary) { keepVoice = true; speech = heard.segments; notes.push(`Videoda sizning ovozingiz topildi — u saqlandi, sun’iy ovoz qo‘shilmadi (${heard.segments.length} ta subtitr).`); }
          else if (work.voiceMode === 'auto') notes.push('Videoda gapirish topilmadi — Google AI Studio “o‘ynab gapirayotgan geymer” ovozi qo‘shildi.');
        } catch (e) {
          if (controller.signal.aborted) throw e;
          notes.push(`Ovozni tekshirib bo‘lmadi (${e instanceof Error ? e.message : 'xato'}).`);
          if (work.voiceMode === 'auto') keepVoice = true;
        }
      } else if (!a.pcm16k && work.voiceMode !== 'generate') {
        notes.push('Videoda ovoz yo‘lagi yo‘q — sharh ovozi yaratiladi.');
      }
      if (!keepVoice && !aiStudioBridgeReady()) {
        keepVoice = true;
        notes.push(`AI sharh ovozi uchun Chrome kengaytmasi v${AISTUDIO_BRIDGE_VERSION} kerak — hozircha asl ovoz qoldirildi.`);
      }

      let highlights: Highlight[] = [];
      let lines: Array<{ t: number; text: string }> = [];
      setStage(keepVoice ? 'AI eng qiziq lahzalarni topmoqda…' : 'AI geymer sharhini yozmoqda (kadrlarni ko‘rib)…');
      const loudMoments = a.energy.map((v, i) => [v, i * 0.5] as const).sort((x, y) => y[0] - x[0]).slice(0, 12).map(([, t]) => t).sort((x, y) => x - y);
      try {
        const c = await writeCommentary({ title: work.idea.title, game: work.idea.robloxGame, recordingPlan: recordingPlanOf(work.idea), language: work.language, durationSec: a.durationSec, frames: a.frames, loudMoments, ...(keepVoice ? { transcript: speech.length ? speech : [{ start: 0, end: 1, text: '(player talks)' }] } : {}) }, controller.signal);
        highlights = c.highlights; lines = c.lines;
        if (!c.sawFrames && !keepVoice) notes.push('AI kadrlarni ko‘ra olmadi — sharh mavzu rejasi va baland lahzalar bo‘yicha yozildi.');
      } catch (e) {
        if (controller.signal.aborted) throw e;
        if (!keepVoice) throw e;
        notes.push(`AI lahzalarni topmadi (${e instanceof Error ? e.message : 'xato'}); zoomlar ovoz balandligiga qarab qo‘yildi.`);
      }

      setStage('Montaj rejasi: bo‘sh joylar kesilmoqda, zoom va effektlar qo‘yilmoqda…');
      // Generated commentary is not in the recording, so it must not protect moments from cuts.
      const plan = buildEditPlan({ durationSec: a.durationSec, energy: a.energy, motion: a.motion, speech: keepVoice ? speech : [], highlights });

      const voices: RobloxVoiceTrack[] = [];
      if (!keepVoice && lines.length) {
        const groups = groupCommentary(lines);
        const audios = await aiStudioSpeak(groups.map((g, i) => ({ id: String(i), text: g.text })), {
          voice: work.voice, style: 'gamer', signal: controller.signal,
          onProgress: (msg) => setStage(`Google AI Studio ovozi: ${msg}`),
        });
        const spoken: Array<{ t: number; durSec: number; text: string; src: string }> = [];
        for (const [i, g] of groups.entries()) {
          const au = audios.find((x) => x.id === String(i));
          if (!au) continue;
          spoken.push({ t: g.t, durSec: await audioDurationSec(au.bytes, au.mimeType), text: g.text, src: bytesToDataUrl(au.bytes, au.mimeType) });
        }
        const placed = placeCommentary(plan.clips, plan.totalSec, spoken);
        for (const p of placed) {
          const s = spoken.find((x) => x.text === p.text);
          if (s) voices.push({ src: s.src, outStart: p.outStart, durSec: p.durSec });
        }
        // Captions of the generated voice, already on the output timeline.
        plan.captions = captionChunks(placed.map((p) => ({ start: p.outStart, end: p.outStart + p.durSec, text: p.text }))).map((c) => ({ outStart: c.start, outEnd: c.end, text: c.text }));
        notes.push(`${placed.length} ta sharh bo‘lagi Google AI Studio ovozida (${work.voice}) qo‘shildi; o‘yin ovozi pasaytirildi.`);
      }
      notes.unshift(`Asl video ${Math.round(a.durationSec)} s → montajdan keyin ${Math.round(plan.totalSec)} s (${Math.round(plan.removedSec)} s zerikarli joy kesildi), ${plan.zooms.length} ta zoom, ${plan.popups.length} ta yozuv, ${plan.shakes.length} ta silkinish, ${plan.effects.length} ta portlash/mem effekti, ${plan.sfx.length} ta mem tovushi.`);
      setResult({ plan, voices, keptVoice: keepVoice, note: notes });
      setStage('Montaj tayyor — pastda ko‘ring va MP4 qilib yuklab oling.');
    } catch (e) {
      const aborted = controller.signal.aborted;
      setError(aborted ? '' : e instanceof Error ? e.message : 'Montaj bajarilmadi.');
      setStage(aborted ? 'Bekor qilindi.' : '');
    } finally {
      if (abort.current === controller) abort.current = null;
      setBusy(false);
    }
  };

  // Meme sounds are synthesized once in the browser (no downloaded clips).
  const sfxBank = useMemo(() => {
    const names = [...new Set((result?.plan.sfx ?? []).map((c) => c.name))] as SfxName[];
    const sources: Partial<Record<SfxName, string>> = {}, durations: Partial<Record<SfxName, number>> = {};
    for (const n of names) { const pcm = synth(n); sources[n] = bytesToDataUrl(toWav(pcm)); durations[n] = pcm.length / SFX_RATE; }
    return { sources, durations };
  }, [result]);

  const props: RobloxCompositionProps | null = useMemo(() => result && fileUrl ? {
    src: fileUrl, clips: result.plan.clips, zooms: result.plan.zooms, shakes: result.plan.shakes, popups: result.plan.popups,
    captions: result.plan.captions, voices: result.voices, title: work?.idea.thumbnailText || work?.idea.title || '',
    gameVolume: result.voices.length ? 0.35 : 1, totalSec: result.plan.totalSec, showTitle, showSubscribe,
    effects: memes ? result.plan.effects : [], sfx: memes ? result.plan.sfx : [], sfxSources: sfxBank.sources, sfxDurations: sfxBank.durations,
  } : null, [result, fileUrl, work, showTitle, showSubscribe, memes, sfxBank]);

  const size = robloxSize(work?.aspect ?? '16:9');
  const totalFrames = props ? Math.max(1, Math.round(props.totalSec * ROBLOX_FPS)) : 1;

  const exportMp4 = async () => {
    if (!props || busy) return;
    const controller = new AbortController();
    abort.current?.abort(); abort.current = controller;
    setBusy(true); setError(''); setExportUrl('');
    try {
      const check = await canRenderMediaOnWeb({ container: 'mp4', videoCodec: 'h264', audioCodec: 'aac', width: size.width, height: size.height });
      if (!check.canRender) throw new Error(check.issues.find((i) => i.severity === 'error')?.message ?? 'Brauzer MP4 kodlay olmaydi (Chrome/Edge kerak).');
      const started = Date.now();
      const inputProps = props as unknown as Record<string, unknown>;
      const out = await renderMediaOnWeb({
        inputProps,
        composition: { id: 'RobloxAutoEdit', component: ExportComponent, width: size.width, height: size.height, fps: ROBLOX_FPS, durationInFrames: totalFrames, defaultProps: inputProps },
        container: 'mp4', videoCodec: 'h264', audioCodec: 'aac', videoBitrate: 'high', audioBitrate: 'high',
        licenseKey: process.env.NEXT_PUBLIC_REMOTION_LICENSE_KEY ?? null,
        signal: controller.signal,
        onProgress: (p) => {
          const done = p.progress ?? 0;
          const eta = done > 0.01 ? Math.round(((Date.now() - started) / 1000) * (1 - done) / done) : null;
          setStage(`MP4 render: ${Math.round(done * 100)}%${eta !== null ? ` · ~${eta} s qoldi` : ''}`);
        },
      });
      const blob = await out.getBlob();
      const name = `${(work?.idea.title ?? 'roblox').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'roblox'}.mp4`;
      setExportUrl(URL.createObjectURL(blob)); setExportName(name);
      setStage(`MP4 tayyor (${(blob.size / 1048576).toFixed(1)} MB).`);
    } catch (e) {
      if (!controller.signal.aborted) setError(formatMp4Error(e));
      else setStage('Bekor qilindi.');
    } finally {
      if (abort.current === controller) abort.current = null;
      setBusy(false);
    }
  };

  if (!work) {
    return <div className="mx-auto max-w-3xl space-y-4 pb-16">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white"><Gamepad2 /> Roblox avto-montaj</h1>
      <div className={section}>
        <p className="text-sm text-gray-300">Hali Roblox mavzusi yo‘q. Avval <Link className="text-yellow-300 underline" href="/dashboard/analysis">AI Tahlil</Link> sahifasida nishadan <strong>“Roblox (o‘yin videolari)”</strong> ni tanlang va “Nishani tahlil qilish” ni bosing. Sayt Roblox YouTube’dagi trend o‘yinlar va eng ko‘p ko‘rilgan videolarni tahlil qilib, bitta mavzu beradi; keyin “Shu mavzuni o‘ynab yozish va avto-montaj” tugmasi sizni shu yerga olib keladi.</p>
      </div>
    </div>;
  }

  const plan = recordingPlanOf(work.idea);
  return <div className="mx-auto max-w-5xl space-y-6 pb-16">
    <header>
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white"><Gamepad2 /> Roblox avto-montaj</h1>
      <p className="mt-1 text-sm text-gray-400">Mavzu → siz o‘ynab yozasiz → sayt o‘zi kesadi, zoom/effekt/subtitr qo‘shadi va kerak bo‘lsa Google AI Studio ovozida sharh beradi. Hammasi brauzeringizda, bepul, API kalitsiz.</p>
      {works.length > 1 && <label className="mt-3 block max-w-md text-xs text-gray-300">Boshqa Roblox mavzusi<select className={field} value={work.id} disabled={busy} onChange={(e) => { const w = loadRobloxWork(e.target.value); if (w) { setWork(w); pickFile(null); } }}>{works.map((w) => <option key={w.id} value={w.id}>{w.idea.title}</option>)}</select></label>}
    </header>

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">01 · MAVZU (TAHLILDAN)</p>
      <h2 className="text-xl font-bold text-white">{work.idea.title}</h2>
      {work.idea.robloxGame && <p className="text-sm text-lime-300">O‘yin: <strong>{work.idea.robloxGame}</strong></p>}
      {(work.idea.hook || work.idea.summary) && <p className="text-sm text-gray-300">{work.idea.hook || work.idea.summary}</p>}
      {work.idea.thumbnailConcept && <p className="text-xs text-gray-400">Miniatyura g‘oyasi: {work.idea.thumbnailConcept}{work.idea.thumbnailText ? ` · yozuv: “${work.idea.thumbnailText}”` : ''}</p>}
      <div className="rounded-lg border border-lime-400/20 bg-lime-400/5 p-3">
        <p className="text-sm font-semibold text-lime-200">Nimani yozib olish kerak (tartib bilan):</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-200">{plan.map((s) => <li key={s}>{s}</li>)}</ol>
        <p className="mt-2 text-xs text-gray-400">Maslahat: OBS yoki Xbox Game Bar (Win+Alt+R) bilan 1080p, 30–60 fps yozing; o‘yin ovozini ham yozing. Mikrofonda gapirsangiz — sayt ovozingizni saqlaydi; jim o‘ynasangiz — AI sharh qo‘shadi. Bo‘sh joylarni o‘chirmang, sayt o‘zi kesadi.</p>
      </div>
      {work.sources.length > 0 && <details className="text-xs text-gray-400"><summary className="cursor-pointer text-yellow-200">Qaysi videolarga asoslangan</summary><ul className="mt-2 space-y-1">{work.sources.map((s) => <li key={s.videoId}><a className="text-yellow-200 underline" target="_blank" rel="noopener noreferrer" href={`https://www.youtube.com/watch?v=${encodeURIComponent(s.videoId)}`}>{s.title}</a>{s.channelTitle ? ` · ${s.channelTitle}` : ''}{s.viewCount ? ` · ${fmt(s.viewCount)} ko‘rish` : ''}</li>)}</ul></details>}
    </section>

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">02 · GAMEPLAY VIDEONI YUKLASH</p>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-white/20 bg-black/20 p-4 text-sm text-gray-200 hover:border-yellow-400/50">
        <Upload size={18} /> {file ? `${file.name} · ${(file.size / 1048576).toFixed(0)} MB` : 'Yozib olgan videoni tanlang (MP4 / WebM / MOV)'}
        <input type="file" accept="video/*" className="hidden" disabled={busy} onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
      </label>
      {fileUrl && !result && <video src={fileUrl} controls className="max-h-72 w-full rounded-lg bg-black" />}
      <p className="text-xs text-gray-500">Video serverga yuborilmaydi — tahlil va montaj brauzeringizda bo‘ladi. Sahifani yangilasangiz videoni qayta tanlang.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-gray-300">Format<select className={field} value={work.aspect} disabled={busy} onChange={(e) => { update({ aspect: e.target.value as RobloxWork['aspect'] }); }}><option value="16:9">16:9 — oddiy YouTube video</option><option value="9:16">9:16 — Shorts (markazdan kesiladi)</option></select></label>
        <label className="text-xs text-gray-300">Ovoz<select className={field} value={work.voiceMode} disabled={busy} onChange={(e) => update({ voiceMode: e.target.value as RobloxWork['voiceMode'] })}><option value="auto">Avtomatik: videoda gapirgan bo‘lsam — saqlash, bo‘lmasa AI sharh</option><option value="keep">Faqat mening ovozim (AI sharh qo‘shmaslik)</option><option value="generate">Har doim AI geymer sharhi (Google AI Studio)</option></select></label>
        <label className="text-xs text-gray-300">Sharh tili<select className={field} value={work.language} disabled={busy} onChange={(e) => update({ language: e.target.value as RobloxWork['language'] })}><option value="en">English (Roblox YouTube’da eng ko‘p ko‘rish)</option><option value="uz">O‘zbekcha</option><option value="ru">Русский</option><option value="es">Español</option></select></label>
        <label className="text-xs text-gray-300">Google AI Studio ovozi<div className="flex gap-2"><select className={field} value={work.voice} disabled={busy} onChange={(e) => update({ voice: e.target.value })}>{GEMINI_VOICES.map((v) => <option key={v.name} value={v.name}>{v.name} — {v.gender === 'Male' ? 'erkak' : 'ayol'}, {v.tone.toLowerCase()}</option>)}</select><button type="button" className="btn btn-secondary mt-1 shrink-0" disabled={busy || !bridge} onClick={() => void previewVoice()} title="Ovozni eshitish"><Play size={14} /></button></div></label>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-gray-300">
        <label className="flex items-center gap-2"><input type="checkbox" checked={showTitle} onChange={(e) => setShowTitle(e.target.checked)} /> Boshida sarlavha</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={showSubscribe} onChange={(e) => setShowSubscribe(e.target.checked)} /> Oxirida “Subscribe”</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={memes} onChange={(e) => setMemes(e.target.checked)} /> Portlash, mem effektlari va tovushlari</label>
      </div>
      {!bridge && <p className="text-xs text-amber-300">AI geymer ovozi Google AI Studio saytida yaratiladi (API kalitsiz, Flow kabi Chrome kengaytmasi orqali). Buning uchun <a className="underline" href={CHROME_BRIDGE_ZIP} download>NurAuto Chrome kengaytmasi</a> v{AISTUDIO_BRIDGE_VERSION}+ kerak va Chrome’da aistudio.google.com ga Google hisobingiz bilan kirgan bo‘lishingiz kerak. Kengaytmasiz ham kesish, zoom, effekt va (ovozingiz bo‘lsa) subtitr ishlaydi.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" disabled={!file || busy} onClick={() => void autoEdit()}>{busy ? <Loader2 className="animate-spin" size={16} /> : <Wand2 size={16} />} Avto-montaj qilish</button>
        {busy && <button type="button" className="btn btn-secondary" onClick={() => abort.current?.abort()}>Bekor qilish</button>}
      </div>
      {stage && <p role="status" className="text-sm text-yellow-200">{stage}</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </section>

    {result && props && <section className={section}>
      <p className="text-xs font-bold text-yellow-400">03 · TAYYOR MONTAJ</p>
      <ul className="space-y-1 text-sm text-gray-300">{result.note.map((n) => <li key={n} className="flex gap-2">{n.startsWith('Asl') ? <Scissors size={14} className="mt-1 shrink-0" /> : <Mic size={14} className="mt-1 shrink-0" />}<span>{n}</span></li>)}</ul>
      <div className="overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${size.width} / ${size.height}`, maxHeight: work.aspect === '9:16' ? 640 : undefined, margin: work.aspect === '9:16' ? '0 auto' : undefined }}>
        <Player component={ExportComponent} inputProps={props as unknown as Record<string, unknown>} durationInFrames={totalFrames} fps={ROBLOX_FPS} compositionWidth={size.width} compositionHeight={size.height} controls style={{ width: '100%', height: '100%' }} acknowledgeRemotionLicense />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void exportMp4()}>{busy ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />} MP4 qilib eksport qilish</button>
        {exportUrl && <a className="btn btn-secondary" href={exportUrl} download={exportName}><Download size={16} /> {exportName} ni yuklab olish</a>}
      </div>
      <p className="text-xs text-gray-500">Render Chrome/Edge’da brauzerning o‘zida bo‘ladi; 10 daqiqalik video bir necha daqiqa olishi mumkin — oynani yopmang.</p>
    </section>}
  </div>;
}
