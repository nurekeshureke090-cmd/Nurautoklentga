'use client';

import { useState } from 'react';
import type { StudioMotionClip } from '@/lib/studio-effects';
import type { ImageOrderSlot } from '@/lib/image-order';

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    let settled = false;
    const timer = setTimeout(() => finish(false), 20000);
    function finish(ok: boolean) {
      if (settled) return; settled = true; clearTimeout(timer);
      const duration = video.duration, valid = ok && Number.isFinite(duration) && duration > 0 && duration <= 120 && video.videoWidth > 0 && video.videoHeight > 0;
      video.onloadedmetadata = null; video.onerror = null; video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url);
      if (valid) resolve(duration); else reject(new Error('Video ochilmadi yoki davomiyligi 120 soniyadan ortiq.'));
    }
    video.preload = 'metadata'; video.onloadedmetadata = () => finish(true); video.onerror = () => finish(false); video.src = url;
  });
}

/** Sound cues are planned automatically in the montage; only optional user video upload remains here. */
export default function StudioEffects({ slots, clips, savedCueCount, disabled, onClip }: {
  slots: ImageOrderSlot[]; clips: StudioMotionClip[]; savedCueCount: number; disabled: boolean;
  onClip: (frame: number, clip: StudioMotionClip | null) => Promise<void>;
}) {
  const [frame, setFrame] = useState(1);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const selected = slots[frame - 1];
  const clip = clips.find(c => c.frame === frame);
  const uploadClip = async (file: File | undefined) => {
    if (!file || !selected) return;
    if (!['video/mp4', 'video/webm'].includes(file.type) || file.size > 30 * 1024 * 1024 || file.size === 0) { setError('MP4 yoki WebM video tanlang (ko‘pi bilan 30 MB).'); return; }
    setUploading(true); setError('');
    try {
      const durationSec = await readVideoDuration(file);
      const src = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Video o‘qilmadi.')); reader.onerror = () => reject(new Error('Video o‘qilmadi.')); reader.readAsDataURL(file); });
      await onClip(frame, { frame, src, durationSec });
    } catch (e) { setError(e instanceof Error ? e.message : 'Video saqlanmadi.'); }
    finally { setUploading(false); }
  };
  return <section className="space-y-3 rounded-2xl border border-yellow-400/25 bg-[#111118] p-4 sm:p-6">
    <div><p className="text-xs font-bold text-yellow-400">AVTOMATIK OVOZ EFFEKTLARI</p><h2 className="mt-1 text-lg font-bold text-white">Ovoz effektlari avtomatik qo‘shiladi</h2>
      <p className="mt-1 text-xs text-gray-300">Video yig‘ilganda har bir kadrga past ovozli, turli effektlar qo‘shiladi. Kadr matniga moslik oddiy qoidalar bilan taxmin qilinadi va har doim aniq bo‘lmasligi mumkin. Diktor ovozi va asl rasmlar o‘zgarmaydi.</p>
      {savedCueCount > 0 && <p className="mt-1 text-xs text-amber-200">Avvalgi {savedCueCount} ta effekt ma’lumoti saqlanadi. Kadr va vaqtga moslari ishlatiladi; boshqa kadrlarga avtomatik effekt qo‘shiladi.</p>}
    </div>
    <details className="border-t border-white/10 pt-3"><summary className="cursor-pointer text-sm font-semibold text-white">Tayyor harakatli videoni kadrga qo‘shish (ixtiyoriy)</summary>
      <div className="mt-3 space-y-2"><p className="text-xs text-gray-400">MP4/WebM klip asl rasmni o‘chirmaydi. Klip ovozi o‘chiriladi; diktor ovozi saqlanadi. Video davomiyligi kadr vaqtining 0,5–2 baravariga mos bo‘lishi kerak. Veo intro ustun turadi.</p>
        <label className="block max-w-lg text-xs text-gray-300">Video uchun kadr<select className="mt-1 w-full rounded bg-black p-2 text-xs text-white" value={frame} disabled={disabled || uploading} onChange={e => setFrame(Number(e.target.value))}>{slots.map((slot, i) => <option value={i + 1} key={`${slot.part}-${slot.shot}`}>#{i + 1} · {slot.prompt.slice(0, 80)}</option>)}</select></label>
        {clip ? <p className="text-xs text-gray-300">#{frame} uchun video saqlangan. <button type="button" disabled={disabled || uploading} className="ml-2 text-red-300 underline" onClick={() => { if (window.confirm('Shu kadrga biriktirilgan videoni loyihadan olib tashlaysizmi? Asl rasm qoladi.')) void onClip(frame, null).catch(e => setError(e instanceof Error ? e.message : 'Video olib tashlanmadi.')); }}>Videoni olib tashlash</button></p> : <label className="block text-xs text-gray-300">#{frame} uchun video (ko‘pi bilan 30 MB)<input className="mt-1 block w-full text-xs" type="file" accept="video/mp4,video/webm" disabled={disabled || uploading} onChange={e => { void uploadClip(e.target.files?.[0]); e.target.value = ''; }}/></label>}
        {clip && <video controls muted playsInline src={clip.src} className="max-h-64 w-full rounded bg-black"/>}
        {uploading && <p role="status" className="text-xs text-yellow-200">Video tekshirilmoqda va saqlanmoqda…</p>}
        {clips.length > 0 && <p className="text-xs text-gray-400">Video biriktirilgan kadrlar: {clips.map(c => `#${c.frame}`).join(', ')}</p>}
        {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      </div>
    </details>
  </section>;
}
