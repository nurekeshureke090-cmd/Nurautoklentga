'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Player } from '@remotion/player';
import { canRenderMediaOnWeb, renderMediaOnWeb } from '@remotion/web-renderer';
import { Copy, Download, Loader2, Music, PartyPopper, Trash2, Upload, Wand2 } from 'lucide-react';
import { AlienDanceComposition, ALIEN_FPS, type AlienDanceProps, type AlienSprite } from '@/components/alien-dance/AlienDanceComposition';
import {
  ALIEN_COLOURS, ALIEN_FLOW_HEADER, ALIEN_FLOW_STYLE, DANCE_POSES, DEFAULT_ALIEN_SETTINGS, alienSize, buildFlowItems, buildScenes,
  estimateBpm, fitBeatGrid, type AlienDanceSettings, type FlowPoseItem,
} from '@/lib/alien-dance/plan';
import { synthDanceLoop, wavBytes, onsetEnvelope } from '@/lib/alien-dance/music';
import { base64ToBlob, builtinBackground, cutoutPose, decodeAudio, puppetSprite } from '@/lib/alien-dance/assets';
import { alienStore } from '@/lib/alien-dance/storage';
import { CHROME_BRIDGE_ZIP, buildFlowMasterTemplate, isExtensionInstalled, pingExtension, runFlow } from '@/lib/flow-extension';
import { formatMp4Error } from '@/lib/mp4-export-diagnostics';

const section = 'rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6 space-y-3';
const field = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
const SETTINGS_KEY = 'nurauto_alien_dance_settings';
const ExportComponent = AlienDanceComposition as unknown as ComponentType<Record<string, unknown>>;

interface StoredPose { blob: Blob; width: number; height: number }
interface StoredMusic { blob: Blob; name: string; durationSec: number; bpm: number; beatOffset?: number }

function loadSettings(): AlienDanceSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_ALIEN_SETTINGS, ...(JSON.parse(raw) as Partial<AlienDanceSettings>) };
  } catch { /* ignore */ }
  return DEFAULT_ALIEN_SETTINGS;
}

export default function AlienDancePage() {
  const [settings, setSettings] = useState<AlienDanceSettings>(DEFAULT_ALIEN_SETTINGS);
  const [poses, setPoses] = useState<Record<string, AlienSprite>>({});     // flow item id -> cut-out
  const [flowBgs, setFlowBgs] = useState<Record<number, string>>({});      // scene index -> url
  const [puppets, setPuppets] = useState<Record<string, AlienSprite[]>>({});
  const [builtinBgs, setBuiltinBgs] = useState<string[]>([]);
  const [music, setMusic] = useState<{ url: string; name: string; durationSec: number; bpm: number; beatOffset: number } | null>(null);
  const [synthUrl, setSynthUrl] = useState('');
  const [bridge, setBridge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [failed, setFailed] = useState<string[]>([]);
  const [uploadAlien, setUploadAlien] = useState('green');
  const [confetti, setConfetti] = useState(true);
  const [exportUrl, setExportUrl] = useState('');
  const [exportName, setExportName] = useState('');
  const abort = useRef<AbortController | null>(null);
  const cancelFlow = useRef<(() => void) | null>(null);
  const urls = useRef<string[]>([]);
  const track = (blob: Blob) => { const u = URL.createObjectURL(blob); urls.current.push(u); return u; };

  // Restore settings + stored Flow assets; idea title can come from AI Tahlil (?title=).
  useEffect(() => {
    const s = loadSettings();
    const title = new URLSearchParams(window.location.search).get('title');
    setSettings(title ? { ...s, title } : s);
    void pingExtension(2500).then(setBridge);
    void (async () => {
      try {
        const keys = await alienStore.keys();
        const p: Record<string, AlienSprite> = {}, b: Record<number, string> = {};
        for (const k of keys) {
          if (k.startsWith('pose:')) { const v = await alienStore.get<StoredPose>(k); if (v) p[k.slice(5)] = { src: track(v.blob), width: v.width, height: v.height }; }
          else if (k.startsWith('bg:')) { const v = await alienStore.get<Blob>(k); if (v) b[Number(k.slice(3))] = track(v); }
        }
        const m = await alienStore.get<StoredMusic>('music');
        setPoses(p); setFlowBgs(b);
        if (m) setMusic({ url: track(m.blob), name: m.name, durationSec: m.durationSec, bpm: m.bpm, beatOffset: m.beatOffset ?? 0 });
      } catch { /* IndexedDB unavailable: work stays in memory */ }
    })();
    const list = urls.current;
    return () => { for (const u of list) URL.revokeObjectURL(u); };
  }, []);

  const update = useCallback((patch: Partial<AlienDanceSettings>) => {
    setSettings((s) => { const next = { ...s, ...patch }; try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* ignore */ } return next; });
  }, []);

  const size = alienSize(settings.aspect);

  // Code-drawn fallback aliens (used for any alien that has no Flow poses yet).
  useEffect(() => {
    let live = true;
    void (async () => {
      const out: Record<string, AlienSprite[]> = {};
      for (const c of ALIEN_COLOURS) {
        out[c.id] = [];
        for (const p of DANCE_POSES.slice(0, Math.max(2, settings.posesPerAlien))) {
          const s = await puppetSprite(c.hex, p.rig);
          out[c.id]!.push({ src: track(s.blob), width: s.width, height: s.height });
        }
      }
      if (live) setPuppets(out);
    })();
    return () => { live = false; };
  }, [settings.posesPerAlien]);

  useEffect(() => {
    let live = true;
    void Promise.all([0, 1, 2].map((i) => builtinBackground(i, size.width, size.height))).then((b) => { if (live) setBuiltinBgs(b.map(track)); });
    return () => { live = false; };
  }, [size.width, size.height]);

  // Built-in music, regenerated when the length or tempo changes.
  useEffect(() => {
    if (music) return;
    const id = setTimeout(() => {
      const pcm = synthDanceLoop(Math.min(settings.durationSec, 600), settings.bpm, settings.seed);
      const wav = wavBytes(pcm);
      setSynthUrl(track(new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' })));
    }, 300);
    return () => clearTimeout(id);
  }, [music, settings.durationSec, settings.bpm, settings.seed]);

  const items = useMemo(() => buildFlowItems(settings), [settings]);
  const flowPrompt = useMemo(() => buildFlowMasterTemplate(items, { header: ALIEN_FLOW_HEADER, style: ALIEN_FLOW_STYLE }), [items]);

  const sprites = useMemo(() => {
    const out: Record<string, AlienSprite[]> = {};
    for (const id of settings.cast) {
      const flow = Object.entries(poses).filter(([k]) => k.startsWith(`alien-${id}-`)).sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
      out[id] = flow.length >= 2 ? flow : (puppets[id] ?? []);
    }
    return out;
  }, [settings.cast, poses, puppets]);

  const backgrounds = useMemo(() => {
    const flow = Object.keys(flowBgs).map(Number).sort((a, b) => a - b).map((k) => flowBgs[k]!);
    return flow.length ? flow : builtinBgs;
  }, [flowBgs, builtinBgs]);

  const bpm = music?.bpm ?? settings.bpm;
  const props: AlienDanceProps | null = useMemo(() => {
    const audio = music ? { src: music.url, durationSec: music.durationSec, volume: 1 } : synthUrl ? { src: synthUrl, durationSec: Math.min(settings.durationSec, 600), volume: 0.9 } : null;
    if (!backgrounds.length || !settings.cast.some((id) => sprites[id]?.length)) return null;
    return { durationSec: settings.durationSec, bpm, beatOffset: music?.beatOffset ?? 0, seed: settings.seed, scenes: buildScenes(settings, backgrounds.length), sprites, backgrounds, music: audio, confetti };
  }, [settings, sprites, backgrounds, music, synthUrl, bpm, confetti]);

  const savePose = async (itemId: string, blob: Blob) => {
    const cut = await cutoutPose(blob);
    if (!cut) return false;
    await alienStore.put(`pose:${itemId}`, cut).catch(() => undefined);
    const url = track(cut.blob);
    setPoses((p) => ({ ...p, [itemId]: { src: url, width: cut.width, height: cut.height } }));
    return true;
  };
  const saveBg = async (scene: number, blob: Blob) => {
    await alienStore.put(`bg:${scene}`, blob).catch(() => undefined);
    const url = track(blob);
    setFlowBgs((b) => ({ ...b, [scene]: url }));
  };

  const runFlowImages = async (only?: FlowPoseItem[]) => {
    if (busy) return;
    const list = only ?? items;
    if (!isExtensionInstalled() && !(await pingExtension(2500))) { setError('NurAuto Chrome kengaytmasi topilmadi. Uni o‘rnating va Chrome’da labs.google/flow ga kiring.'); return; }
    setBusy(true); setError(''); setFailed([]); setStage(`Flow’ga ${list.length} ta rasm buyrug‘i yuborilmoqda…`);
    const bad: string[] = [];
    let done = 0;
    const pending: Promise<unknown>[] = [];
    try {
      const { promise, cancel } = runFlow(list.map((i) => ({ id: i.id, prompt: i.prompt, mode: 'image' as const })), {
        masterPrompt: buildFlowMasterTemplate(list, { header: ALIEN_FLOW_HEADER, style: ALIEN_FLOW_STYLE }),
        onProgress: (p) => setStage(`Flow: ${p.current}/${p.total} · ${p.message}`),
        onMedia: (m) => {
          const item = list.find((i) => i.id === m.id);
          if (!item || m.isVideo) return;
          const blob = base64ToBlob(m.base64, m.mimeType);
          pending.push((item.kind === 'background' ? saveBg(item.scene ?? 0, blob).then(() => true) : savePose(item.id, blob)).then((ok) => {
            done++;
            if (!ok) bad.push(item.id);
            setStage(`Flow’dan ${done}/${list.length} ta rasm olindi${bad.length ? ` · ${bad.length} tasining fonini olib bo‘lmadi` : ''}`);
          }));
        },
      });
      cancelFlow.current = cancel;
      const res = await promise;
      await Promise.all(pending);
      setFailed(bad);
      setStage(`${res.cancelled ? 'To‘xtatildi. ' : ''}Flow’dan ${done} ta rasm olindi${res.errors.length ? `, ${res.errors.length} tasi xato bilan` : ''}. Pastda montajni ko‘ring.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Flow ishlamadi.');
    } finally { cancelFlow.current = null; setBusy(false); }
  };

  const missing = useMemo(() => items.filter((i) => (i.kind === 'pose' ? !poses[i.id] : !flowBgs[i.scene ?? 0])), [items, poses, flowBgs]);

  const uploadPoses = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setError('');
    const bad: string[] = [];
    let n = Object.keys(poses).filter((k) => k.startsWith(`alien-${uploadAlien}-`)).length;
    for (const f of Array.from(files)) {
      const ok = await savePose(`alien-${uploadAlien}-upload-${String(n++).padStart(3, '0')}`, f);
      if (!ok) bad.push(f.name);
    }
    setBusy(false);
    setStage(`${files.length - bad.length} ta poza qo‘shildi.`);
    if (bad.length) setError(`Fonini ajratib bo‘lmadi: ${bad.join(', ')}. Rasmda personaj oq (yoki bir xil rangli) fonda bo‘lishi kerak.`);
  };

  const uploadBgs = async (files: FileList | null) => {
    if (!files?.length) return;
    const start = Math.max(-1, ...Object.keys(flowBgs).map(Number)) + 1;
    for (const [i, f] of Array.from(files).entries()) await saveBg(start + i, f);
    setStage(`${files.length} ta fon qo‘shildi.`);
  };

  const uploadMusic = async (file: File | null) => {
    if (!file) return;
    setError(''); setStage('Musiqa tempi (BPM) va zarblari aniqlanmoqda…');
    try {
      const a = await decodeAudio(file);
      const { env, envRate } = onsetEnvelope(a.pcm, a.rate);
      const grid = fitBeatGrid(env, envRate, estimateBpm(env, envRate));
      const m: StoredMusic = { blob: file, name: file.name, durationSec: a.durationSec, bpm: grid.bpm, beatOffset: grid.offset };
      await alienStore.put('music', m).catch(() => undefined);
      setMusic({ url: track(file), name: m.name, durationSec: m.durationSec, bpm: m.bpm, beatOffset: m.beatOffset ?? 0 });
      // The video lasts as long as the track by default (the user can still change it).
      update({ durationSec: Math.max(10, Math.round(a.durationSec)) });
      setStage(`Musiqa: ${file.name} · ${Math.round(a.durationSec)} s · ~${m.bpm} BPM. Alienlar shu musiqa zarblarida poza almashtiradi.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Musiqani o‘qib bo‘lmadi.'); setStage(''); }
  };

  const clearFlow = async () => {
    if (!window.confirm('Flow’dan olingan barcha pozalar, fonlar va yuklangan musiqa o‘chirilsinmi?')) return;
    await alienStore.clear().catch(() => undefined);
    setPoses({}); setFlowBgs({}); setMusic(null); setFailed([]); setStage('Tozalandi.');
  };

  const totalFrames = Math.max(1, Math.round(settings.durationSec * ALIEN_FPS));

  const exportMp4 = async () => {
    if (!props || busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true); setError(''); setExportUrl('');
    try {
      const check = await canRenderMediaOnWeb({ container: 'mp4', videoCodec: 'h264', audioCodec: 'aac', width: size.width, height: size.height });
      if (!check.canRender) throw new Error(check.issues.find((i) => i.severity === 'error')?.message ?? 'Brauzer MP4 kodlay olmaydi (Chrome/Edge kerak).');
      const started = Date.now();
      const inputProps = props as unknown as Record<string, unknown>;
      const out = await renderMediaOnWeb({
        inputProps,
        composition: { id: 'AlienDance', component: ExportComponent, width: size.width, height: size.height, fps: ALIEN_FPS, durationInFrames: totalFrames, defaultProps: inputProps },
        container: 'mp4', videoCodec: 'h264', audioCodec: 'aac', videoBitrate: 'high', audioBitrate: 'high',
        licenseKey: process.env.NEXT_PUBLIC_REMOTION_LICENSE_KEY ?? null,
        signal: controller.signal,
        onProgress: (p) => {
          const d = p.progress ?? 0;
          const eta = d > 0.01 ? Math.round(((Date.now() - started) / 1000) * (1 - d) / d) : null;
          setStage(`MP4 render: ${Math.round(d * 100)}%${eta !== null ? ` · ~${eta} s qoldi` : ''}`);
        },
      });
      const blob = await out.getBlob();
      const name = `${settings.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'alien-dance'}.mp4`;
      setExportUrl(URL.createObjectURL(blob)); setExportName(name);
      setStage(`MP4 tayyor (${(blob.size / 1048576).toFixed(1)} MB).`);
    } catch (e) {
      if (!controller.signal.aborted) setError(formatMp4Error(e)); else setStage('Bekor qilindi.');
    } finally { abort.current = null; setBusy(false); }
  };

  const flowCount = Object.keys(poses).length;
  const usingPuppets = settings.cast.filter((id) => !Object.keys(poses).some((k) => k.startsWith(`alien-${id}-`)));

  return <div className="mx-auto max-w-5xl space-y-6 pb-16">
    <header>
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white"><PartyPopper /> Alien Dance</h1>
      <p className="mt-1 text-sm text-gray-400">Bolalar uchun “raqs tushayotgan alienlar” videosi — AI video generatorsiz. Flow har bir alien uchun bir nechta poza rasmini chizadi, sayt fonini olib tashlab oq kontur qo‘shadi, keyin pozalarni musiqa ritmida almashtirib, sakratib, konfetti va fonlar bilan montaj qiladi. Hammasi bepul, brauzeringizda.</p>
    </header>

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">01 · VIDEO SOZLAMALARI</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-gray-300 sm:col-span-3">Sarlavha<input className={field} value={settings.title} disabled={busy} onChange={(e) => update({ title: e.target.value })} /></label>
        <label className="text-xs text-gray-300">Davomiyligi<select className={field} value={settings.durationSec} disabled={busy} onChange={(e) => update({ durationSec: Number(e.target.value) })}>{[...new Set([30, 60, 180, 300, 600, settings.durationSec])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>{music && s === Math.round(music.durationSec) ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} (musiqa uzunligi)` : s < 60 ? `${s} soniya` : s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} daqiqa`}</option>)}</select></label>
        <label className="text-xs text-gray-300">Format<select className={field} value={settings.aspect} disabled={busy} onChange={(e) => update({ aspect: e.target.value as AlienDanceSettings['aspect'], onScreen: e.target.value === '9:16' ? 3 : 5 })}><option value="16:9">16:9 — YouTube video</option><option value="9:16">9:16 — Shorts</option></select></label>
        <label className="text-xs text-gray-300">Ekranda bir vaqtda<select className={field} value={settings.onScreen} disabled={busy} onChange={(e) => update({ onScreen: Number(e.target.value) })}>{[3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} ta alien</option>)}</select></label>
        <label className="text-xs text-gray-300">Har bir alien uchun poza<select className={field} value={settings.posesPerAlien} disabled={busy} onChange={(e) => update({ posesPerAlien: Number(e.target.value) })}>{[4, 6, 8, 10].map((n) => <option key={n} value={n}>{n} ta poza</option>)}</select></label>
        <label className="text-xs text-gray-300">Fon almashishi<select className={field} value={settings.sceneSec} disabled={busy} onChange={(e) => update({ sceneSec: Number(e.target.value) })}>{[10, 15, 20, 30, 45].map((n) => <option key={n} value={n}>har {n} soniyada</option>)}</select></label>
        <label className="text-xs text-gray-300">Fonlar soni (Flow)<select className={field} value={settings.sceneCount} disabled={busy} onChange={(e) => update({ sceneCount: Number(e.target.value) })}>{[3, 4, 6, 8].map((n) => <option key={n} value={n}>{n} ta</option>)}</select></label>
      </div>
      <div>
        <p className="text-xs text-gray-300">Alienlar (ranglar)</p>
        <div className="mt-1 flex flex-wrap gap-2">{ALIEN_COLOURS.map((c) => {
          const on = settings.cast.includes(c.id);
          return <button key={c.id} type="button" disabled={busy} onClick={() => update({ cast: on ? settings.cast.filter((x) => x !== c.id) : ALIEN_COLOURS.map((x) => x.id).filter((x) => x === c.id || settings.cast.includes(x)) })}
            className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${on ? 'border-white/40 text-white' : 'border-white/10 text-gray-500'}`}><span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.hex, opacity: on ? 1 : 0.3 }} />{c.label}</button>;
        })}</div>
      </div>
    </section>

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">02 · POZA RASMLARI (GOOGLE FLOW)</p>
      <p className="text-sm text-gray-300">Flow {settings.cast.length} ta alien × {settings.posesPerAlien} ta poza + {Math.min(settings.sceneCount, 8)} ta fon = <strong>{items.length} ta rasm</strong> chizadi (oq fonda, butun tanasi bilan). Sayt har birining oq fonini o‘zi olib tashlaydi va stiker kontur qo‘shadi. Flow rasmlari bo‘lmagan alienlar uchun hozircha kodda chizilgan 2D alien ishlatiladi.</p>
      <p className="text-xs text-gray-400">Tayyor: {flowCount} ta poza, {Object.keys(flowBgs).length} ta fon{usingPuppets.length ? ` · Flow pozasi yo‘q: ${usingPuppets.map((id) => ALIEN_COLOURS.find((c) => c.id === id)?.label).join(', ')}` : ''}</p>
      {!bridge && <p className="text-xs text-amber-300">Avtomatik yuborish uchun <a className="underline" href={CHROME_BRIDGE_ZIP} download>NurAuto Chrome kengaytmasi</a> kerak va Chrome’da labs.google/flow ga kirgan bo‘lishingiz kerak. Kengaytmasiz: pastdagi buyruqni nusxalab Flow’ga qo‘ying, rasmlarni yuklab olib, “Pozalarni yuklash” orqali qo‘shing.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" disabled={busy || !settings.cast.length} onClick={() => void runFlowImages()}>{busy && cancelFlow.current ? <Loader2 className="animate-spin" size={16} /> : <Wand2 size={16} />} Flow’da hammasini yaratish</button>
        {missing.length > 0 && missing.length < items.length && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void runFlowImages(missing)}>Yetishmagan {missing.length} tasini yaratish</button>}
        {busy && cancelFlow.current && <button type="button" className="btn btn-secondary" onClick={() => cancelFlow.current?.()}>To‘xtatish</button>}
        <button type="button" className="btn btn-secondary" onClick={() => void navigator.clipboard.writeText(flowPrompt).then(() => setStage('Flow buyrug‘i nusxalandi.'))}><Copy size={16} /> Buyruqni nusxalash</button>
        {(flowCount > 0 || Object.keys(flowBgs).length > 0 || music) && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void clearFlow()}><Trash2 size={16} /> Tozalash</button>}
      </div>
      {failed.length > 0 && <p className="text-xs text-amber-300">Fonini ajratib bo‘lmagan rasmlar (Flow oq fon o‘rniga manzara chizgan): {failed.join(', ')}. “Yetishmagan … yaratish” bilan qayta so‘rang.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-gray-300">
          <p className="font-semibold text-white">Pozalarni qo‘lda yuklash</p>
          <select className={field} value={uploadAlien} onChange={(e) => setUploadAlien(e.target.value)}>{ALIEN_COLOURS.map((c) => <option key={c.id} value={c.id}>{c.label} alien</option>)}</select>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-yellow-200"><Upload size={14} /> PNG/JPG tanlash (oq fondagi personaj)<input type="file" accept="image/*" multiple className="hidden" disabled={busy} onChange={(e) => void uploadPoses(e.target.files)} /></label>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-gray-300">
          <p className="font-semibold text-white">Fonlarni qo‘lda yuklash</p>
          <p className="mt-1 text-gray-400">Bo‘sh manzara rasmlari (personajsiz), 16:9.</p>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-yellow-200"><Upload size={14} /> Rasmlarni tanlash<input type="file" accept="image/*" multiple className="hidden" disabled={busy} onChange={(e) => void uploadBgs(e.target.files)} /></label>
        </div>
      </div>
      {flowCount > 0 && <div className="flex flex-wrap gap-2 rounded-lg bg-black/20 p-2">{Object.entries(poses).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => <img key={k} src={v.src} alt={k} title={k} className="h-20 w-auto" />)}</div>}
      <details className="text-xs text-gray-400"><summary className="cursor-pointer text-yellow-200">Flow buyrug‘ini ko‘rish</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-2">{flowPrompt}</pre></details>
    </section>

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">03 · ORQA MUSIQA (COFFIN DANCE)</p>
      <p className="text-sm text-gray-300">Coffin Dance (yoki boshqa) musiqa faylini kompyuteringizdan tanlang. Sayt uning tempi (BPM) va zarblarini o‘zi topadi, alienlar shu zarblarda poza almashtiradi va sakraydi. Video uzunligi musiqa uzunligiga tenglanadi. Fayl faqat brauzeringizda qoladi, serverga yuklanmaydi.</p>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-white/20 bg-black/20 p-4 text-sm text-gray-200 hover:border-yellow-400/50">
        <Music size={18} /> {music ? `${music.name} · ${Math.round(music.durationSec)} s` : 'Coffin Dance musiqa faylini tanlash (MP3 / WAV / M4A)'}
        <input type="file" accept="audio/*" className="hidden" disabled={busy} onChange={(e) => void uploadMusic(e.target.files?.[0] ?? null)} />
      </label>
      {music
        ? <div className="flex flex-wrap items-end gap-3 text-xs text-gray-300">
            <span>Topilgan temp: <strong className="text-white">{music.bpm} BPM</strong>, birinchi zarb {music.beatOffset.toFixed(2)} s da.</span>
            <label>Temp noto‘g‘ri bo‘lsa<select className={field} value={music.bpm} onChange={(e) => { const next = { ...music, bpm: Number(e.target.value) }; setMusic(next); void alienStore.get<StoredMusic>('music').then((m) => m && alienStore.put('music', { ...m, bpm: next.bpm })); }}>{[...new Set([music.bpm / 2, music.bpm, music.bpm * 2, 126])].filter((b) => b >= 50 && b <= 220).sort((a, b) => a - b).map((b) => <option key={b} value={b}>{b} BPM</option>)}</select></label>
            <button type="button" className="underline" onClick={() => { void alienStore.del('music'); setMusic(null); }}>Musiqani olib tashlash</button>
          </div>
        : <div className="grid gap-3 sm:grid-cols-2"><p className="text-xs text-amber-300">Hozircha fayl tanlanmagan — ko‘rib chiqish uchun saytning o‘z bolalar biti ishlatilmoqda.</p>
            <label className="text-xs text-gray-300">Ichki bit tempi<select className={field} value={settings.bpm} onChange={(e) => update({ bpm: Number(e.target.value) })}>{[96, 110, 120, 126, 140].map((b) => <option key={b} value={b}>{b} BPM</option>)}</select></label></div>}
      <label className="flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={confetti} onChange={(e) => setConfetti(e.target.checked)} /> Konfetti va yulduzchalar</label>
    </section>

    {stage && <p role="status" className="text-sm text-yellow-200">{stage}</p>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

    <section className={section}>
      <p className="text-xs font-bold text-yellow-400">04 · MONTAJ VA EKSPORT</p>
      {props ? <>
        <div className="overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${size.width} / ${size.height}`, maxHeight: settings.aspect === '9:16' ? 640 : undefined, margin: settings.aspect === '9:16' ? '0 auto' : undefined }}>
          <Player component={ExportComponent} inputProps={props as unknown as Record<string, unknown>} durationInFrames={totalFrames} fps={ALIEN_FPS} compositionWidth={size.width} compositionHeight={size.height} controls loop style={{ width: '100%', height: '100%' }} acknowledgeRemotionLicense />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void exportMp4()}>{busy && abort.current ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />} MP4 qilib eksport qilish</button>
          {busy && abort.current && <button type="button" className="btn btn-secondary" onClick={() => abort.current?.abort()}>Bekor qilish</button>}
          {exportUrl && <a className="btn btn-secondary" href={exportUrl} download={exportName}><Download size={16} /> {exportName}</a>}
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => update({ seed: Math.floor(Math.random() * 100000) })}>Boshqa raqs tartibi</button>
        </div>
        <p className="text-xs text-gray-500">Render Chrome/Edge’da brauzerning o‘zida bo‘ladi; 3 daqiqalik 1080p video bir necha daqiqa oladi — oynani yopmang.</p>
      </> : <p className="flex items-center gap-2 text-sm text-gray-400"><Loader2 className="animate-spin" size={16} /> Alienlar va fonlar tayyorlanmoqda…</p>}
    </section>
  </div>;
}
