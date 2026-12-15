'use client';

import { useRef, useState } from 'react';
import { Copy, Sparkles, Square, Trash2, Video } from 'lucide-react';
import { VEO_INTRO_SEC, veoIntroPrompts, veoStyleForNiche, type IntroClip } from '@/lib/veo-intro';
import { pavoBridgeMessage, pavoBridgeReady, pavoGenerateVideos } from '@/lib/pavo-video';

type Frame = { startSec: number; durationSec: number; voiceText?: string; prompt?: string; num: number };

const section = 'rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6';
const FLOW_URL = 'https://labs.google/fx/tools/flow';

/** Ask every time: Veo spends Flow credits / daily limit. */
export const VEO_PERMISSION_TEXT =
  'Veo video Google Flow kreditlarini (yoki kunlik limitini) sarflaydi. Faqat videoning birinchi ~40 soniyasi uchun ishlatiladi. Ruxsat berasizmi?';

function readBlobClip(file: Blob, name: string): Promise<IntroClip> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`${name} o‘qilmadi.`));
    reader.onload = () => {
      const src = String(reader.result);
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => resolve({ src, durationSec: video.duration });
      video.onerror = () => reject(new Error(`${name} video emas yoki ochilmadi.`));
      video.src = src;
    };
    reader.readAsDataURL(file);
  });
}

const readClip = (file: File) => readBlobClip(file, file.name);

export default function StudioVeoIntro({
  title, niche, clips, wordSync, disabled, getFrames, onClips, onWordSync,
}: {
  title?: string;
  niche?: string;
  clips: IntroClip[];
  wordSync: boolean;
  disabled?: boolean;
  /** Timeline frames (no Whisper) so intro prompts follow the narration. */
  getFrames: () => Promise<Frame[]>;
  onClips: (clips: IntroClip[]) => void;
  onWordSync: (on: boolean) => void;
}) {
  const [prompts, setPrompts] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [slots, setSlots] = useState<(IntroClip | null)[]>([]);
  const [failed, setFailed] = useState<number[]>([]);
  const [pavoStatus, setPavoStatus] = useState('');
  const [pavoRunning, setPavoRunning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const preparePrompts = async () => {
    setError(''); setWorking(true);
    try { setPrompts(veoIntroPrompts(await getFrames(), title, undefined, veoStyleForNiche(niche))); }
    catch (e) { setError(e instanceof Error ? e.message : 'Promptlar tayyorlanmadi.'); }
    finally { setWorking(false); }
  };

  const openFlow = async (only?: number[]) => {
    if (!prompts?.length) return;
    // Permission every single time, never remembered.
    if (!window.confirm(VEO_PERMISSION_TEXT)) { setError('Ruxsat berilmadi: intro rasmlar bilan qoladi.'); return; }
    const text = prompts.map((p, i) => ({ p, n: i + 1 })).filter((x) => !only || only.includes(x.n - 1)).map((x) => `#${x.n} ${x.p}`).join('\n\n');
    try { await navigator.clipboard.writeText(text); } catch { /* clipboard optional */ }
    window.open(FLOW_URL, '_blank', 'noopener');
  };

  /** Commit to the video only when no gap sits before the last finished clip. */
  const commitIfContiguous = (all: (IntroClip | null)[]) => {
    const last = all.map((c) => !!c).lastIndexOf(true);
    if (last < 0 || all.slice(0, last + 1).some((c) => !c)) return false;
    onClips(all.slice(0, last + 1) as IntroClip[]);
    return true;
  };

  const runPavo = async () => {
    if (!prompts?.length) return;
    if (!pavoBridgeReady()) { setError(pavoBridgeMessage()); return; }
    setError(''); setFailed([]);
    const total = prompts.length;
    const got: (IntroClip | null)[] = Array.from({ length: total }, () => null);
    setSlots(got.slice());
    const ctl = new AbortController();
    abortRef.current = ctl;
    setPavoRunning(true);
    setPavoStatus(`Pavo AI fonda video yaratmoqda: 0/${total} … (sahifa ko‘rinmaydi)`);
    const reads: Promise<void>[] = [];
    try {
      const res = await pavoGenerateVideos(prompts.map((p, i) => ({ id: `clip-${i + 1}`, prompt: p })), {
        aspect: '16:9',
        signal: ctl.signal,
        onProgress: (msg, done, tot) => setPavoStatus(`Pavo AI fonda video yaratmoqda: ${Math.min(done + 1, tot)}/${tot} … (sahifa ko‘rinmaydi) ${msg}`),
        onItem: (c) => {
          const idx = Number(c.id.replace('clip-', '')) - 1;
          if (!(idx >= 0 && idx < total)) return;
          reads.push(readBlobClip(new Blob([c.bytes as BlobPart], { type: c.mimeType }), `Pavo #${idx + 1}`)
            .then((clip) => { got[idx] = clip; setSlots(got.slice()); })
            .catch(() => { /* counted as failed below */ }));
        },
      });
      await Promise.all(reads);
      setSlots(got.slice());
      const missing = got.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
      setFailed(res.loginRequired ? [] : missing);
      if (res.loginRequired) {
        setError('Pavo AI’ga kirish kerak: ochilgan oynada bir marta kiring, so‘ng «Bepul yaratish» ni qayta bosing.');
      } else if (missing.length) {
        commitIfContiguous(got);
        setPavoStatus('');
      } else { onClips(got as IntroClip[]); setPavoStatus('Pavo AI hamma kliplarni yaratdi.'); }
    } catch (e) {
      await Promise.allSettled(reads);
      if ((e as Error)?.name === 'AbortError') setPavoStatus('To‘xtatildi.');
      else { setError(e instanceof Error ? e.message : 'Pavo AI video yaratmadi.'); setPavoStatus(''); }
      setSlots(got.slice());
      setFailed(got.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0));
    } finally { abortRef.current = null; setPavoRunning(false); }
  };

  const fillSlot = async (idx: number, file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const clip = await readClip(file);
      const next = slots.slice(); next[idx] = clip;
      const left = failed.filter((i) => i !== idx);
      setSlots(next); setFailed(left);
      if (!left.length) onClips(next as IntroClip[]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Video yuklanmadi.'); }
  };

  const saveWithoutGaps = () => onClips(slots.filter((c): c is IntroClip => !!c));

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError('');
    try {
      const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      onClips([...clips, ...await Promise.all(sorted.map(readClip))]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Video yuklanmadi.'); }
  };

  return <div className={`${section} space-y-4`}>
    <div>
      <p className="text-xs font-bold text-yellow-400">07 · OVOZ SINXRONI VA VEO INTRO</p>
      <h2 className="mt-1 text-lg font-bold text-white">So‘zma-so‘z sinxron va birinchi {VEO_INTRO_SEC} soniya uchun Veo</h2>
    </div>
    <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${wordSync ? 'border-yellow-400 bg-yellow-400/5' : 'border-white/10'}`}>
      <input type="checkbox" className="mt-1" checked={wordSync} disabled={disabled} onChange={(e) => onWordSync(e.target.checked)} />
      <span><span className="block text-sm font-semibold text-white">So‘zma-so‘z sinxron (Whisper, bepul, brauzerda)</span>
        <span className="block text-xs text-gray-400">Har bir rasm diktor o‘sha kadrning birinchi so‘zini aytgan soniyada chiqadi. Birinchi marta ~80 MB model yuklanadi (keyin brauzerda saqlanadi). So‘zlar aniqlanmasa, eski taxminiy vaqt ishlatiladi.</span></span>
    </label>
    <div className="space-y-2 rounded-lg border border-white/10 p-3">
      <p className="text-sm font-semibold text-white">Veo intro</p>
      <p className="text-xs text-gray-400">Veo faqat videoning boshidagi ~{VEO_INTRO_SEC} soniya uchun. Qolgan qism — har ovoz bo‘lagiga bitta rasm. Pavo AI bepul (o‘z Pavo hisobingiz bilan), ko‘rinmas/minimallashgan oynada fonda ishlaydi va har klipni 3 martagacha qayta urinadi; yaratilmagan kliplar uchun Flow Veo zaxira sifatida taklif qilinadi (Flow kreditini sarflagani uchun har safar ruxsat so‘raydi). Ruxsat bermasangiz yoki klip yuklamasangiz, intro rasmlar bilan qoladi.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary" disabled={disabled || working} onClick={() => void preparePrompts()}>Veo promptlarini tayyorlash</button>
        {prompts && <button type="button" className="btn btn-primary" disabled={disabled} onClick={() => void openFlow()}><Video size={15} /> Ruxsat berib Flow’da Veo ochish</button>}
        {prompts && <button type="button" className="btn btn-primary" disabled={disabled || pavoRunning} onClick={() => void runPavo()}><Sparkles size={15} /> Bepul yaratish (Pavo AI, fonda)</button>}
        {pavoRunning && <button type="button" className="btn btn-secondary" onClick={() => abortRef.current?.abort()}><Square size={14} /> To‘xtatish</button>}
      </div>
      {pavoStatus && <p role="status" className="text-xs text-yellow-200">{pavoStatus}</p>}
      {failed.length > 0 && !pavoRunning && <div className="space-y-2 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-100">
        <p className="font-semibold">Flow Veo zaxira</p>
        {failed.map((i) => <p key={i}>Pavo #{i + 1} ni 3 marta urinib ham yarata olmadi.</p>)}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-secondary" disabled={disabled} onClick={() => void openFlow(failed)}><Video size={15} /> Qolganlarini Flow Veo’da yaratish</button>
          <button type="button" className="btn btn-secondary" disabled={disabled} onClick={saveWithoutGaps}>Bo‘sh joylarsiz saqlash</button>
        </div>
        {failed.map((i) => <label key={i} className="block text-gray-300">#{i + 1} uchun Flow klipini yuklash
          <input className="mt-1 block w-full text-xs" type="file" accept="video/mp4,video/webm" disabled={disabled} onChange={(e) => { void fillSlot(i, e.target.files?.[0]); e.target.value = ''; }} />
        </label>)}
      </div>}
      {prompts && <ol className="max-h-56 space-y-2 overflow-auto text-xs text-gray-300">{prompts.map((p, i) => <li key={i} className="flex gap-2"><span className="text-yellow-300">#{i + 1}</span><span className="flex-1">{p}</span><button type="button" aria-label={`${i + 1}-promptni nusxalash`} className="text-yellow-300" onClick={() => void navigator.clipboard.writeText(p)}><Copy size={13} /></button></li>)}</ol>}
      <label className="block text-xs text-gray-300">Flow’dan yuklab olingan Veo kliplarini tartib bilan qo‘shing (mp4)
        <input className="mt-1 block w-full text-xs" type="file" accept="video/mp4,video/webm" multiple disabled={disabled} onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
      </label>
      {clips.length > 0 && <div className="flex flex-wrap items-center gap-2 text-xs text-gray-300">
        {clips.map((c, i) => <span key={i} className="rounded bg-white/5 px-2 py-1">#{i + 1} · {c.durationSec.toFixed(1)} s</span>)}
        <button type="button" className="inline-flex items-center gap-1 text-red-300" disabled={disabled} onClick={() => onClips([])}><Trash2 size={13} /> Kliplarni olib tashlash</button>
      </div>}
    </div>
    {error && <p role="alert" className="text-xs text-amber-200">{error}</p>}
  </div>;
}
