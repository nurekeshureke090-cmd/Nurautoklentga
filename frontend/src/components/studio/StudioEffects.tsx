'use client';

import { useState } from 'react';
import RemotionPreview from '@/components/montage/RemotionPreview';
import { imageFileUrl } from '@/lib/api';
import { studioSfxSources } from '@/lib/studio-sfx';
import { STUDIO_SFX_NAMES, type StickAction, type StickSelection, type StudioSfxCue, type StudioSfxName, type StudioMotionClip } from '@/lib/studio-effects';
import type { ImageOrderSlot } from '@/lib/image-order';

const input = 'mt-1 w-full rounded bg-black p-2 text-xs text-white';
const sfxLabels: Record<StudioSfxName, string> = { whoosh: 'Whoosh · o‘tish', boom: 'Boom · zarba', heartbeat: 'Yurak urishi', footstep: 'Qadam', clink: 'Qadah jarangi' };
const actionLabels: Record<StickAction, string> = { gesture: 'Qo‘l ishorasi', toast: 'Qadah ko‘tarish', walk: 'Yurish harakati' };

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

export default function StudioEffects({ slots, figures, cues, clips, disabled, onFigures, onCues, onClip }: {
  slots: ImageOrderSlot[]; figures: StickSelection[]; cues: StudioSfxCue[]; clips: StudioMotionClip[]; disabled: boolean;
  onFigures: (figures: StickSelection[]) => void; onCues: (cues: StudioSfxCue[]) => void; onClip: (frame: number, clip: StudioMotionClip | null) => Promise<void>;
}) {
  const [frame, setFrame] = useState(1);
  const [action, setAction] = useState<StickAction>('gesture');
  const [side, setSide] = useState<'left' | 'right'>('right');
  const [sfx, setSfx] = useState<StudioSfxName>('whoosh');
  const [offset, setOffset] = useState(0);
  const [volume, setVolume] = useState(0.2);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const selected = slots[frame - 1];
  const isVideo = !!selected && (selected.src.startsWith('data:video/') || selected.src.includes('/storage/videos/'));
  const selection: StickSelection = { frame, action, side };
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
  const addCue = () => {
    if (!selected || !Number.isFinite(offset) || offset < 0 || offset > 600 || !Number.isFinite(volume) || volume < 0 || volume > 1) { setError('Kadr, vaqt va ovoz balandligini tekshiring.'); return; }
    setError(''); onCues([...cues, { frame, name: sfx, offsetSec: offset, volume }]);
  };
  const playSample = () => {
    try { const source = studioSfxSources([sfx])[sfx]; if (source) { const audio = new Audio(source.src); audio.volume = volume; void audio.play().catch(() => setError('Namunani eshitib bo‘lmadi.')); } }
    catch { setError('Namunani eshitib bo‘lmadi.'); }
  };
  return <section className="space-y-4 rounded-2xl border border-yellow-400/25 bg-[#111118] p-4 sm:p-6">
    <div><p className="text-xs font-bold text-yellow-400">STICKMAN VA OVOZ EFFEKTLARI</p><h2 className="mt-1 text-lg font-bold text-white">Kadrga harakat va tovush qo‘shish</h2>
      <p className="mt-1 text-xs text-gray-300">Stickman — rasm ustiga qo‘yiladigan alohida chizilgan qahramon. Rasm ichidagi odam avtomatik jonlanmaydi. Asl rasm va diktor ovozi o‘zgarmaydi. Kadrlar tartibi o‘zgarsa effektlarni qayta tekshiring. Veo intro kadrni almashtirsa, shu joydagi stickman ko‘rinmaydi.</p></div>
    <label className="block max-w-lg text-xs text-gray-300">Kadrni tanlang<select className={input} value={frame} disabled={disabled} onChange={e => setFrame(Number(e.target.value))}>{slots.map((slot, i) => <option value={i + 1} key={`${slot.part}-${slot.shot}`}>#{i + 1} · {slot.prompt.slice(0, 80)}</option>)}</select></label>
    {selected && <div className="grid gap-3 lg:grid-cols-2"><div><p className="mb-1 text-xs text-gray-300">Tanlangan kadr #{frame}</p>{isVideo ? <div className="grid aspect-video place-items-center bg-black text-xs text-gray-400">Video kadr</div> : <RemotionPreview key={`${frame}-${action}-${side}`} frames={[{ num: frame, src: imageFileUrl(selected.src), prompt: selected.prompt, sceneNum: selected.part, startSec: 0, durationSec: 3.5, stick: selection }]} aspectRatio="16:9" subtitles={false}/>}<p className="mt-1 text-xs text-gray-400">Namuna: 3,5 soniya, ovozsiz. Saqlash uchun quyidagi tugmani bosing.</p></div>
      <div className="space-y-3"><label className="block text-xs text-gray-300">Harakat<select className={input} value={action} disabled={disabled} onChange={e => setAction(e.target.value as StickAction)}>{(Object.keys(actionLabels) as StickAction[]).map(key => <option key={key} value={key}>{actionLabels[key]}</option>)}</select></label>
        <label className="block text-xs text-gray-300">Joylashuv<select className={input} value={side} disabled={disabled} onChange={e => setSide(e.target.value as 'left' | 'right')}><option value="left">Chap</option><option value="right">O‘ng</option></select></label>
        <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || isVideo} onClick={() => onFigures([...figures.filter(f => f.frame !== frame), selection])}>Shu kadrga stickman qo‘shish</button><button type="button" className="btn btn-secondary btn-sm ml-2" disabled={disabled} onClick={() => {
          const seen = new Set(figures.map(f => f.frame));
          const added = slots.flatMap((slot, i) => seen.has(i + 1) || slot.src.startsWith('data:video/') || slot.src.includes('/storage/videos/') ? [] : [{ frame: i + 1, action, side }]);
          if (added.length && window.confirm(`${added.length} ta rasm kadrga bir xil stickman harakati qo‘shiladi. Oldin tanlanganlari o‘zgarmaydi. Davom etilsinmi?`)) onFigures([...figures, ...added]);
        }}>Barcha qolgan rasmlarga qo‘shish</button><p className="text-xs text-amber-200">Ommaviy qo‘shish har bir kadrga bir xil harakatni qo‘yadi; u sahna mazmunini avtomatik tushunmaydi.</p>
      </div></div>}
    {figures.length > 0 && <div className="flex flex-wrap gap-2">{figures.map(f => <span key={f.frame} className="rounded bg-white/5 p-2 text-xs text-white">#{f.frame} · {actionLabels[f.action]} · {f.side === 'left' ? 'chap' : 'o‘ng'} <button type="button" disabled={disabled} className="ml-2 text-red-300 underline" onClick={() => onFigures(figures.filter(x => x.frame !== f.frame))}>Olib tashlash</button></span>)}</div>}
    <div className="space-y-2 border-t border-white/10 pt-4"><h3 className="text-sm font-semibold text-white">Tayyor harakatli videoni shu kadrga qo‘shish</h3><p className="text-xs text-gray-400">Boshqa dasturda yaratilgan harakatli MP4/WebM klipni istalgan kadrga yuklang. Bu asl rasmni o‘chirmaydi va yangi video yaratmaydi. Klip ovozi o‘chiriladi; diktor ovozi saqlanadi. Video davomiyligi kadr vaqtining 0,5–2 baravariga mos bo‘lishi kerak. Veo intro ustun turadi.</p>
      {clips.some(c => c.frame === frame) ? <p className="text-xs text-gray-300">#{frame} uchun video saqlangan. <button type="button" disabled={disabled || uploading} className="ml-2 text-red-300 underline" onClick={() => { if (window.confirm('Shu kadrga biriktirilgan videoni loyihadan olib tashlaysizmi? Asl rasm qoladi.')) void onClip(frame, null).catch(e => setError(e instanceof Error ? e.message : 'Video olib tashlanmadi.')); }}>Videoni olib tashlash</button></p> : <label className="block text-xs text-gray-300">#{frame} uchun video (ko‘pi bilan 30 MB)<input className="mt-1 block w-full text-xs" type="file" accept="video/mp4,video/webm" disabled={disabled || uploading} onChange={e => { void uploadClip(e.target.files?.[0]); e.target.value = ''; }}/></label>}
      {clips.find(c => c.frame === frame) && <video controls muted playsInline src={clips.find(c => c.frame === frame)!.src} className="max-h-64 w-full rounded bg-black"/>}
      {uploading && <p role="status" className="text-xs text-yellow-200">Video tekshirilmoqda va saqlanmoqda…</p>}
      {clips.length > 0 && <p className="text-xs text-gray-400">Video biriktirilgan kadrlar: {clips.map(c => `#${c.frame}`).join(', ')}</p>}
    </div>
    <div className="space-y-3 border-t border-white/10 pt-4"><h3 className="text-sm font-semibold text-white">Ovoz effektlari</h3><p className="text-xs text-gray-400">Effektlar kadr raqamiga bog‘lanadi; rasm tartibini o‘zgartirsangiz ularni qayta tekshiring. Tanlangan kadrning boshlanishidan necha soniya keyin eshitilishini belgilang. Effektlar brauzerda yaratiladi; montajda diktor ovoziga qo‘shiladi. Kadr davomiyligidan uzun vaqt kiritilsa, video yig‘ishda xabar beriladi.</p>
      <div className="grid gap-3 sm:grid-cols-3"><label className="text-xs text-gray-300">Effekt<select className={input} value={sfx} disabled={disabled} onChange={e => setSfx(e.target.value as StudioSfxName)}>{STUDIO_SFX_NAMES.map(name => <option key={name} value={name}>{sfxLabels[name]}</option>)}</select></label><label className="text-xs text-gray-300">Kadr boshidan soniya<input className={input} type="number" min="0" max="600" step="0.1" value={offset} disabled={disabled} onChange={e => setOffset(e.target.valueAsNumber)}/></label><label className="text-xs text-gray-300">Effekt ovozi: {Math.round(volume * 100)}%<input className="mt-3 w-full" type="range" min="0" max="1" step="0.05" value={volume} disabled={disabled} onChange={e => setVolume(Number(e.target.value))}/></label></div>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={playSample}>Effektni eshitish</button><button type="button" className="btn btn-secondary btn-sm" disabled={disabled || !selected || cues.length >= 200} onClick={addCue}>#{frame} kadrga qo‘shish</button><button type="button" className="btn btn-secondary btn-sm" disabled={disabled || cues.length >= 200} onClick={() => {
        const occupied = new Set(cues.filter(c => c.name === 'whoosh' && c.offsetSec === 0).map(c => c.frame));
        const added = slots.flatMap((_, i) => i > 0 && i % 4 === 0 && !occupied.has(i + 1) ? [{ frame: i + 1, name: 'whoosh' as const, offsetSec: 0, volume: 0.15 }] : []).slice(0, 200 - cues.length);
        if (added.length && window.confirm(`${added.length} ta past ovozli whoosh har to‘rtinchi kadrga qo‘shiladi. Tekshirib, istalganini olib tashlashingiz mumkin. Davom etilsinmi?`)) onCues([...cues, ...added]);
      }}>O‘tishlarga whoosh qo‘shish</button></div>
      {cues.map((c, i) => <p key={`${i}-${c.frame}-${c.name}`} className="text-xs text-gray-300">#{c.frame} · {sfxLabels[c.name]} · +{c.offsetSec} s · {Math.round(c.volume * 100)}% <button type="button" disabled={disabled} className="ml-2 text-red-300 underline" onClick={() => onCues(cues.filter((_, n) => n !== i))}>Olib tashlash</button></p>)}
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </div>
  </section>;
}
