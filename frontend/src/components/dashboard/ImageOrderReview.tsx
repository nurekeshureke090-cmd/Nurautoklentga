'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { imageFileUrl } from '@/lib/api';
import { applyImagePermutation, imageOrderSlots, swapImageOrder } from '@/lib/image-order';
import type { ImageGenerationResponse, Script, VoiceoverResponse } from '@/types';
import { buildFramePromptList, loadScenes } from '@/lib/projects';
import { narrationOf } from '@/lib/synchronized-timeline';
import { aiOrderImages, buildVisualTargets } from '@/lib/visual-alignment';
import { useSettings } from '@/context/SettingsContext';
import { usePipeline } from '@/context/PipelineContext';

export default function ImageOrderReview({ image, script, onChange, voiceoverOverride, onBusyChange, disabled = false }: { image: ImageGenerationResponse; script: Script | null; onChange: (image: ImageGenerationResponse) => void; voiceoverOverride?: VoiceoverResponse | null; onBusyChange?: (busy: boolean) => void; disabled?: boolean }) {
  const { apiKeys } = useSettings();
  const pipeline = usePipeline();
  const voiceover = voiceoverOverride === undefined ? pipeline.voiceover : voiceoverOverride;
  const [provider, setProvider] = useState<'groq' | 'gemini'>('groq');
  useEffect(() => { if (!apiKeys.groqKey.trim() && apiKeys.geminiKey.trim()) setProvider('gemini'); }, [apiKeys.groqKey, apiKeys.geminiKey]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { onBusyChange?.(busy); return () => onBusyChange?.(false); }, [busy, onBusyChange]);
  const [progress, setProgress] = useState('');
  const [beforeAI, setBeforeAI] = useState<ImageGenerationResponse | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const descriptionCache = useRef(new Map<string, string>());
  const currentRef = useRef({ image, script, voiceover });
  currentRef.current = { image, script, voiceover };
  useEffect(() => () => { abortRef.current?.abort(); }, []);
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
  const hasVideo = Boolean(slots?.some(slot => /^data:video\//i.test(slot.src) || slot.src.includes('/storage/videos/')));
  const autoMatch = async () => {
    if (!slots || busy || disabled || hasVideo) return;
    const key = provider === 'groq' ? apiKeys.groqKey : apiKeys.geminiKey;
    if (!key.trim()) { setError(`Sozlamalarda ${provider === 'groq' ? 'Groq' : 'Gemini'} API kalitini kiriting.`); return; }
    try {
      const scenes = image.sceneProjectId ? loadScenes(image.sceneProjectId) : undefined;
      if (scenes && buildFramePromptList(scenes) !== image.scenePromptList) throw new Error('Sahna rejasi o‘zgargan; shu reja uchun rasmlar va ovoz kerak.');
      const targets = buildVisualTargets(image, script, voiceover, scenes);
      if (!window.confirm(`AI ${slots.length} ta rasmning kichraytirilgan nusxalarini va ssenariy matnini ${provider === 'groq' ? 'Groq' : 'Google Gemini'} xizmatiga yuborib solishtiradi. API kvotasi yoki to‘lovi sarflanishi mumkin. Davom etilsinmi?`)) return;
      const controller = new AbortController(); abortRef.current = controller;
      setBusy(true); setError(''); setProgress(`0/${slots.length} rasm tahlil qilindi`);
      const indexes = await aiOrderImages({
        sources: slots.map((slot) => imageFileUrl(slot.src)), targets,
        key, provider, signal: controller.signal, cache: descriptionCache.current,
        onProgress: (done, total) => setProgress(done === total ? 'Rasmlar ovoz matniga moslanmoqda…' : `${done}/${total} rasm tahlil qilindi`),
      });
      if (controller.signal.aborted) return;
      if (currentRef.current.image !== image || currentRef.current.script !== script || currentRef.current.voiceover !== voiceover) throw new Error('Tahlil vaqtida loyiha o‘zgardi. Rasmlar o‘zgartirilmadi, qayta urinib ko‘ring.');
      const reordered = applyImagePermutation(image, script, indexes);
      setBeforeAI(image);
      onChange(reordered);
      setChecked(false); setProgress('AI tartibni tuzdi. Video oldindan ko‘rilganda mosligini tekshiring.');
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) setError(err instanceof Error ? err.message : String(err));
      else setProgress('Bekor qilindi. Rasmlar o‘zgartirilmadi.');
    } finally { abortRef.current = null; setBusy(false); }
  };
  if (!slots) return <div role="alert" className="card text-sm text-amber-200">Kadrlar to‘liq emas yoki tartibini aniqlab bo‘lmadi. Mavjud rasmlarni saqlang; to‘liq natija olingach tartibni tekshiring.</div>;
  return <section className="card space-y-4" aria-label="Rasmlar tartibini tekshirish">
    <div>
      <h2 className="text-base font-bold text-white">1 dan {slots.length} gacha rasmlar tartibi</h2>
      <p className="mt-1 text-sm text-amber-200">AI rasm ichidagi narsalarni ko‘rib, ularni ssenariy va ovoz matniga mos tartiblaydi. Flow kelish tartibi kafolat emas. AI natijasi taxminiy — videoni tekshiring.</p>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">Bu rasmlarni qayta yaratmaydi. Videoda shu tartib ishlatiladi; kadr davomiyligi tegishli ovoz uzunligiga bo‘linadi.</p>
    </div>
    <div className="space-y-2 rounded-lg border border-violet-500/30 p-3">
      <label className="mr-3 text-xs text-white">AI xizmati <select value={provider} disabled={busy || disabled} onChange={(event) => { setProvider(event.target.value as 'groq' | 'gemini'); descriptionCache.current.clear(); }} className="ml-2 rounded bg-black/40 p-2 text-white"><option value="groq">Groq</option><option value="gemini">Gemini</option></select></label>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || disabled || hasVideo} onClick={autoMatch}>AI bilan ovozga moslab joylash</button>
      {hasVideo && <p className="text-xs text-amber-200">Video kadrlar uchun AI moslash hozircha ishlamaydi. Kadrlarni qo‘lda tekshirib, tasdiqlang.</p>}
      {busy && <button type="button" className="btn btn-ghost btn-sm ml-2" onClick={() => abortRef.current?.abort()}>Bekor qilish</button>}
      {!busy && !disabled && beforeAI && image.orderMethod === 'ai' && <button type="button" className="btn btn-ghost btn-sm ml-2" onClick={() => { onChange(beforeAI); setBeforeAI(null); setProgress('Oldingi tartib tiklandi.'); }}>Oldingi tartibni tiklash</button>}
      <p className="text-xs text-[var(--text-secondary)]">Tanlangan xizmat API kaliti Sozlamalarda bo‘lishi kerak. Rasmlarning kichraytirilgan nusxalari va ovoz matni tanlangan xizmatga yuboriladi. Vaqtlar matn asosida taxmin qilinadi, so‘zma-so‘z emas.</p>
      {progress && <p role="status" className="text-xs text-violet-200">{progress}</p>}
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs text-white">Birinchi raqam <input aria-label="Birinchi kadr raqami" className="ml-1 w-20 rounded bg-black/40 p-2 text-white" type="number" disabled={busy || disabled} min={1} max={slots.length} value={first} onChange={(e) => setFirst(e.target.value)} /></label>
      <label className="text-xs text-white">Ikkinchi raqam <input aria-label="Ikkinchi kadr raqami" className="ml-1 w-20 rounded bg-black/40 p-2 text-white" type="number" disabled={busy || disabled} min={1} max={slots.length} value={second} onChange={(e) => setSecond(e.target.value)} /></label>
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy || disabled} onClick={() => { try { onChange(swapImageOrder(image, script, Number(first) - 1, Number(second) - 1)); setBeforeAI(null); setChecked(false); setError(''); } catch (err) { setError(err instanceof Error ? err.message : String(err)); } }}>Rasmlarni almashtirish</button>
    </div>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    <div className="grid max-h-[32rem] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
      {slots.map((slot, i) => {
        const part = script?.structure.find((entry) => entry.part === slot.part);
        const voiceText = image.sceneFrames ? sceneTexts?.[i] : image.images.find(p=>p.part === slot.part)?.shotNarrations?.[slot.shot] ?? (part ? narrationOf(part) : '');
        return <div key={`${slot.part}-${slot.shot}`} className="rounded-lg border border-white/10 p-2">
          <p className="mb-1 text-sm font-bold text-white">#{String(i + 1).padStart(2, '0')}{!image.sceneFrames && <> · {slot.part}-qism</>}</p>
          {slot.src.startsWith('data:video/') || slot.src.includes('/storage/videos/') ? <video src={imageFileUrl(slot.src)} controls preload="metadata" className="aspect-video w-full object-cover" /> : <img src={imageFileUrl(slot.src)} alt={`${i + 1}-kadr`} loading="lazy" className="aspect-video w-full object-cover" />}
          <p className="mt-1 break-words text-xs text-[var(--text-secondary)]">{slot.prompt}</p>
          {voiceText && <details className="mt-1 text-xs text-violet-200"><summary className="cursor-pointer">Qism ovoz matni</summary><p className="mt-1 whitespace-pre-wrap">{voiceText}</p></details>}
        </div>;
      })}
    </div>
    {!image.orderVerified ? <div className="space-y-2">
      <label className="flex items-start gap-2 text-sm text-white"><input type="checkbox" disabled={busy || disabled} checked={checked} onChange={(e) => setChecked(e.target.checked)} /> Barcha raqamlangan rasmlarni promptlar bilan solishtirdim, tartibi to‘g‘ri.</label>
      <button type="button" disabled={!checked || busy || disabled} className="btn btn-primary btn-sm" onClick={() => { onChange({ ...image, orderSlots: slots.map(({ part, shot }) => ({ part, shot })), orderVerified: true, orderMethod: 'manual' }); setChecked(false); }}>Tartibni tasdiqlash</button>
    </div> : <p className="text-sm text-emerald-300">{image.orderMethod === 'ai' ? 'AI rasmlarni ovoz matniga moslab joylashtirdi. Natijani tekshiring.' : 'Rasmlar tartibi tasdiqlangan.'} Almashtirsangiz, qayta tasdiqlash kerak bo‘ladi.</p>}
  </section>;
}
