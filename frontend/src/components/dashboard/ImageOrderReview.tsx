'use client';

import { useEffect, useMemo, useState } from 'react';
import { imageFileUrl } from '@/lib/api';
import { imageOrderSlots, swapImageOrder } from '@/lib/image-order';
import type { ImageGenerationResponse, Script } from '@/types';
import { buildFramePromptList, loadScenes } from '@/lib/projects';
import { narrationOf } from '@/lib/synchronized-timeline';

export default function ImageOrderReview({ image, script, onChange }: { image: ImageGenerationResponse; script: Script | null; onChange: (image: ImageGenerationResponse) => void }) {
  const slots = useMemo(() => imageOrderSlots(image, script), [image, script]);
  const [first, setFirst] = useState('1');
  const [second, setSecond] = useState('2');
  const [error, setError] = useState('');
  const [checked, setChecked] = useState(false);
  const [sceneTexts, setSceneTexts] = useState<string[] | null>(null);
  useEffect(() => {
    if (!image.sceneProjectId || !image.scenePromptList) { setSceneTexts(null); return; }
    const scenes = loadScenes(image.sceneProjectId);
    setSceneTexts(buildFramePromptList(scenes) === image.scenePromptList ? scenes.flatMap((scene) => scene.frames.map(() => scene.voiceText)) : null);
  }, [image.sceneProjectId, image.scenePromptList]);
  if (!slots) return <div role="alert" className="card text-sm text-amber-200">Kadrlar to‘liq emas yoki tartibini aniqlab bo‘lmadi. Mavjud rasmlarni saqlang; to‘liq natija olingach tartibni tekshiring.</div>;
  return <section className="card space-y-4" aria-label="Rasmlar tartibini tekshirish">
    <div>
      <h2 className="text-base font-bold text-white">1 dan {slots.length} gacha rasmlar tartibi</h2>
      <p className="mt-1 text-sm text-amber-200">Flow rasmlarni ekranga chiqish tartibida yuboradi; bu har doim ularning haqiqiy raqamini kafolatlamaydi. Har bir rasmni ostidagi prompt bilan solishtiring. Noto‘g‘ri ikkita rasm raqamini kiritib almashtiring — promptlar o‘z joyida qoladi.</p>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">Bu rasmlarni qayta yaratmaydi. Videoda shu tartib ishlatiladi; kadr davomiyligi tegishli ovoz uzunligiga bo‘linadi.</p>
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs text-white">Birinchi raqam <input aria-label="Birinchi kadr raqami" className="ml-1 w-20 rounded bg-black/40 p-2 text-white" type="number" min={1} max={slots.length} value={first} onChange={(e) => setFirst(e.target.value)} /></label>
      <label className="text-xs text-white">Ikkinchi raqam <input aria-label="Ikkinchi kadr raqami" className="ml-1 w-20 rounded bg-black/40 p-2 text-white" type="number" min={1} max={slots.length} value={second} onChange={(e) => setSecond(e.target.value)} /></label>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { try { onChange(swapImageOrder(image, script, Number(first) - 1, Number(second) - 1)); setChecked(false); setError(''); } catch (err) { setError(err instanceof Error ? err.message : String(err)); } }}>Rasmlarni almashtirish</button>
    </div>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    <div className="grid max-h-[32rem] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
      {slots.map((slot, i) => {
        const part = script?.structure.find((entry) => entry.part === slot.part);
        const voiceText = image.sceneFrames ? sceneTexts?.[i] : part ? narrationOf(part) : '';
        return <div key={`${slot.part}-${slot.shot}`} className="rounded-lg border border-white/10 p-2">
          <p className="mb-1 text-sm font-bold text-white">#{String(i + 1).padStart(2, '0')}{!image.sceneFrames && <> · {slot.part}-qism</>}</p>
          {slot.src.startsWith('data:video/') || slot.src.includes('/storage/videos/') ? <video src={imageFileUrl(slot.src)} controls preload="metadata" className="aspect-video w-full object-cover" /> : <img src={imageFileUrl(slot.src)} alt={`${i + 1}-kadr`} loading="lazy" className="aspect-video w-full object-cover" />}
          <p className="mt-1 break-words text-xs text-[var(--text-secondary)]">{slot.prompt}</p>
          {voiceText && <details className="mt-1 text-xs text-violet-200"><summary className="cursor-pointer">Qism ovoz matni</summary><p className="mt-1 whitespace-pre-wrap">{voiceText}</p></details>}
        </div>;
      })}
    </div>
    {!image.orderVerified ? <div className="space-y-2">
      <label className="flex items-start gap-2 text-sm text-white"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> Barcha raqamlangan rasmlarni promptlar bilan solishtirdim, tartibi to‘g‘ri.</label>
      <button type="button" disabled={!checked} className="btn btn-primary btn-sm" onClick={() => { onChange({ ...image, orderSlots: slots.map(({ part, shot }) => ({ part, shot })), orderVerified: true }); setChecked(false); }}>Tartibni tasdiqlash</button>
    </div> : <p className="text-sm text-emerald-300">Rasmlar tartibi tasdiqlangan. Almashtirsangiz, qayta tasdiqlash kerak bo‘ladi.</p>}
  </section>;
}
