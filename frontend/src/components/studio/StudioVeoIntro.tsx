'use client';

import { useState } from 'react';
import { Copy, Trash2, Video } from 'lucide-react';
import { VEO_INTRO_SEC, veoIntroPrompts, veoStyleForNiche, type IntroClip } from '@/lib/veo-intro';

type Frame = { startSec: number; durationSec: number; voiceText?: string; prompt?: string; num: number };

const section = 'rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6';
const FLOW_URL = 'https://labs.google/fx/tools/flow';

/** Ask every time: Veo spends Flow credits / daily limit. */
export const VEO_PERMISSION_TEXT =
  'Veo video Google Flow kreditlarini (yoki kunlik limitini) sarflaydi. Faqat videoning birinchi ~40 soniyasi uchun ishlatiladi. Ruxsat berasizmi?';

function readClip(file: File): Promise<IntroClip> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`${file.name} o‘qilmadi.`));
    reader.onload = () => {
      const src = String(reader.result);
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => resolve({ src, durationSec: video.duration });
      video.onerror = () => reject(new Error(`${file.name} video emas yoki ochilmadi.`));
      video.src = src;
    };
    reader.readAsDataURL(file);
  });
}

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

  const preparePrompts = async () => {
    setError(''); setWorking(true);
    try { setPrompts(veoIntroPrompts(await getFrames(), title, undefined, veoStyleForNiche(niche))); }
    catch (e) { setError(e instanceof Error ? e.message : 'Promptlar tayyorlanmadi.'); }
    finally { setWorking(false); }
  };

  const openFlow = async () => {
    if (!prompts?.length) return;
    // Permission every single time, never remembered.
    if (!window.confirm(VEO_PERMISSION_TEXT)) { setError('Ruxsat berilmadi: intro rasmlar bilan qoladi.'); return; }
    try { await navigator.clipboard.writeText(prompts.map((p, i) => `#${i + 1} ${p}`).join('\n\n')); } catch { /* clipboard optional */ }
    window.open(FLOW_URL, '_blank', 'noopener');
  };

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
      <p className="text-xs text-gray-400">Veo faqat videoning boshidagi ~{VEO_INTRO_SEC} soniya uchun. Qolgan qism — har ovoz bo‘lagiga bitta rasm. Veo kredit sarflagani uchun har safar ruxsat so‘raladi; ruxsat bermasangiz yoki klip yuklamasangiz, intro rasmlar bilan qoladi.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary" disabled={disabled || working} onClick={() => void preparePrompts()}>Veo promptlarini tayyorlash</button>
        {prompts && <button type="button" className="btn btn-primary" disabled={disabled} onClick={() => void openFlow()}><Video size={15} /> Ruxsat berib Flow’da Veo ochish</button>}
      </div>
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
