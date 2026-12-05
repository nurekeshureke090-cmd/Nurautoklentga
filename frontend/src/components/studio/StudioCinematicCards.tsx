'use client';
import { useEffect, useState } from 'react';
import RemotionPreview from '@/components/montage/RemotionPreview';
import { applyCinematicCards, type CinematicCardSelection } from '@/lib/cinematic-card';
import { imageFileUrl } from '@/lib/api';
import type { ImageOrderSlot } from '@/lib/image-order';

const input = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
export default function StudioCinematicCards({ slots, selections, motionFrames, disabled, onChange }: {
  slots: ImageOrderSlot[];
  selections: CinematicCardSelection[];
  motionFrames: number[];
  disabled: boolean;
  onChange: (next: CinematicCardSelection[]) => void;
}) {
  const [target, setTarget] = useState(1);
  const [source, setSource] = useState(slots.length > 1 ? 2 : 1);
  const [side, setSide] = useState<'left' | 'right'>('right');
  const [style, setStyle] = useState<'light' | 'neon'>('light');
  // Slot numbers can change after an image reorder; keep the editor in range.
  useEffect(() => { if (target > slots.length) setTarget(1); if (source > slots.length) setSource(1); }, [slots.length, target, source]);
  const sourceIsVideo = (src: string) => /^data:video\//i.test(src) || src.includes('/storage/videos/');
  const isValid = Boolean(slots[target - 1]?.src && slots[source - 1]?.src && !sourceIsVideo(slots[source - 1]!.src));
  const selection: CinematicCardSelection = { target, source, side, style };
  const sampleFrames = slots.map((slot, i) => ({ num: i + 1, src: imageFileUrl(slot.src) }));
  const selected = applyCinematicCards(sampleFrames, [selection]).find(f => f.num === target);
  const targetSlot = slots[target - 1];
  const save = () => onChange([...selections.filter(item => item.target !== target), selection].sort((a, b) => a.target - b.target));
  return <section className="space-y-4 rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6">
    <div><p className="text-xs font-bold text-yellow-400">06 · KINEMATOGRAFIK KARTALAR</p><h2 className="mt-1 text-lg font-bold text-white">Kadr yonida rasm paydo bo‘lishi</h2>
      <p className="mt-2 text-sm text-gray-300">Asosiy kadr va uning ustida chiqadigan boshqa rasmni o‘zingiz tanlang. Karta zoom bilan kiradi; chap yoki o‘ng tomonga joylashtiring. Bu 2D ustma-ust montaj: odam avtomatik ajratilmaydi, karta uning ustini yopishi mumkin. Haqiqiy 3D portal yoki video ichidagi harakat yaratilmaydi.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-xs text-gray-300">Asosiy kadr<select className={input} value={target} disabled={disabled} onChange={e => setTarget(Number(e.target.value))}>{slots.map((_, i) => <option value={i + 1} key={i}>#{i + 1}</option>)}</select></label>
      <label className="text-xs text-gray-300">Kartadagi rasm<select className={input} value={source} disabled={disabled} onChange={e => setSource(Number(e.target.value))}>{slots.map((slot, i) => <option value={i + 1} key={i} disabled={sourceIsVideo(slot.src)}>#{i + 1}{sourceIsVideo(slot.src) ? ' (video qo‘llanmaydi)' : ''}</option>)}</select></label>
      <label className="text-xs text-gray-300">Joylashuv<select className={input} value={side} disabled={disabled} onChange={e => setSide(e.target.value as 'left' | 'right')}><option value="right">O‘ng tomonda</option><option value="left">Chap tomonda</option></select></label>
      <label className="text-xs text-gray-300">Uslub<select className={input} value={style} disabled={disabled} onChange={e => setStyle(e.target.value as 'light' | 'neon')}><option value="light">Oq kinematik karta</option><option value="neon">Yorqin neon karta</option></select></label>
    </div>
    {isValid && selected && targetSlot && <div className="space-y-2"><p className="text-xs text-gray-300">Sinov · #{target} ustida #{source} (ovozsiz, 3.5 soniya)</p><RemotionPreview key={`${target}-${source}-${side}-${style}-${motionFrames.includes(target)}`} frames={[{ num: target, src: selected.src, prompt: targetSlot.prompt, sceneNum: targetSlot.part, startSec: 0, durationSec: 3.5, card: selected.card, ...(motionFrames.includes(target) ? {motion: 'perspective-sweep' as const} : {}) }]} aspectRatio="16:9" subtitles={false}/></div>}
    {!isValid && <p className="text-xs text-amber-200">Kartaga rasm tanlang. Video klipni karta ichida ko‘rsatish hozircha qo‘llanmaydi.</p>}
    <button type="button" className="btn btn-secondary" disabled={disabled || !isValid} onClick={save}>{selections.some(x => x.target === target) ? 'Shu kadrdagi kartani almashtirish' : 'Kartani shu kadrga qo‘shish'}</button>
    {selections.length > 0 && <div className="space-y-2"><p className="text-xs text-gray-400">Saqlangan kartalar: {selections.length}</p><div className="flex flex-wrap gap-2">{selections.map(item => <span key={item.target} className="inline-flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-white">#{item.target} ← #{item.source} · {item.side === 'left' ? 'chap' : 'o‘ng'} · {item.style === 'neon' ? 'neon' : 'oq'}<button type="button" disabled={disabled} onClick={() => onChange(selections.filter(x => x.target !== item.target))} aria-label={`#${item.target} kartani olib tashlash`} className="text-rose-300 underline">Olib tashlash</button></span>)}</div></div>}
    <p className="text-xs text-gray-400">Effekt faqat tanlangan kadrlarga qo‘shiladi, ovoz va kadrlar tartibi o‘zgarmaydi. Rasm tartibi o‘zgartirilsa kartalar qayta tanlanadi. Sinov va MP4 bir xil kompozitsiyadan foydalanadi.</p>
  </section>;
}
