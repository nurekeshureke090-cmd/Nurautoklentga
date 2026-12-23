'use client';

import React, { useEffect, useRef, useState } from 'react';
import { generateThumbnailConcept } from '@/lib/thumbnail-concept';
import { CHROME_BRIDGE_VERSION, CHROME_BRIDGE_ZIP, outdatedBridgeMessage, outdatedChromeBridge, pingExtension, recoverFlowImages, runFlow, supportsFlowImageRecovery, type FlowMedia } from '@/lib/flow-extension';
import { downloadStudioThumbnail, newThumbnailDraft, thumbnailConceptUpdate, thumbnailIdeaForWork, thumbnailPromptWithText, thumbnailStyleForWork, thumbnailWithImage, type ThumbnailVisualStyle } from '@/lib/studio-thumbnail';
import type { StudioWork } from '@/lib/unified-studio';
import type { Thumbnail } from '@/types';

const field = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
type RunTask = (kind: string, task: (progress: (message: string) => void) => Promise<void>) => Promise<void>;

export default function StudioThumbnail({ work, update, runTask, disabled, active, progress }: {
  work: StudioWork; update: (patch: Partial<StudioWork>) => Promise<void>; runTask: RunTask; disabled: boolean; active: boolean; progress: string;
}) {
  const thumb = work.thumbnail;
  const [prompt, setPrompt] = useState(thumb?.prompt ?? '');
  const [primary, setPrimary] = useState(thumb?.textOverlay?.primary ?? '');
  const [subject, setSubject] = useState(work.thumbnailSubject ?? '');
  const [visualStyle, setVisualStyle] = useState<ThumbnailVisualStyle>(() => thumbnailStyleForWork(work));
  const [horrorText, setHorrorText] = useState(work.thumbnailHorrorText === true);
  const [secondary, setSecondary] = useState(thumb?.textOverlay?.secondary ?? '');
  const [localError, setLocalError] = useState('');
  const [info, setInfo] = useState('');
  const [candidates, setCandidates] = useState<FlowMedia[]>([]);
  const cancel = useRef<(() => void) | null>(null);
  const noticeRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (localError) noticeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [localError]);
  // Only reset editor on a new concept; not on an ordinary text or image save.
  useEffect(() => { setPrompt(work.thumbnail?.prompt ?? ''); setPrimary(work.thumbnail?.textOverlay?.primary ?? ''); setSecondary(work.thumbnail?.textOverlay?.secondary ?? ''); setSubject(work.thumbnailSubject ?? ''); }, [work.id, Boolean(work.thumbnail)]);
  useEffect(() => { setVisualStyle(thumbnailStyleForWork(work)); setHorrorText(work.thumbnailHorrorText === true); }, [work.id]);
  const draft = (base: Thumbnail): Thumbnail => ({ ...base, prompt, textOverlay: { primary, secondary } });
  const saveEdits = async () => {
    if (!thumb) throw new Error('Avval miniatyura rejasini tayyorlang.');
    const updated = draft(thumb);
    if (updated.prompt !== thumb.prompt || updated.textOverlay.primary !== thumb.textOverlay.primary || updated.textOverlay.secondary !== thumb.textOverlay.secondary) await update({ thumbnail: updated });
    return updated;
  };
  const wrap = (kind: string, task: (progress: (message: string) => void) => Promise<void>) => {
    setLocalError(''); setInfo('');
    void runTask(kind, task).catch(e => { if (e instanceof DOMException && e.name === 'AbortError') setInfo('Ish to‘xtatildi. Oldingi ma’lumotlar saqlangan.'); else setLocalError(e instanceof Error ? e.message : 'Miniatyura ishi tugamadi.'); });
  };
  const concept = () => {
    if (!window.confirm('G‘oya, tadqiqot, ssenariydan qisqa parchalar va kiritilgan qahramon tavsifi miniatyura konsepti uchun tanlangan tashqi AI xizmatiga yuboriladi. Xizmatga qarab limit yoki xarajat bo‘lishi mumkin. Davom etilsinmi?')) return;
    wrap('thumbnail-concept', async progress => {
    if (!work.idea || !work.research || !work.analysis) throw new Error('AI konsept uchun tanlangan g‘oya, tadqiqot va tahlil kerak. Qo‘lda boshlash ham mumkin.');
    const controller = new AbortController(); cancel.current = () => controller.abort();
    try {
      progress('Miniatyura konsepti yaratilmoqda. Bu bir daqiqagacha vaqt olishi mumkin…');
      const idea = thumbnailIdeaForWork(work, subject, visualStyle);
      const thumbnail = await generateThumbnailConcept(idea, work.research, work.analysis.analysis, controller.signal,
        () => window.confirm('Serverdagi bepul Pollinations javob bermadi. Video nomi va g‘oya matnini brauzeringizdan Pollinations xizmatiga yuborib, bepul zaxirani sinashga rozimisiz? Google yoki sayt kalitlari yuborilmaydi.'),
        () => progress('Bepul Pollinations brauzer orqali miniatyura konseptini yaratmoqda…'),
      );
      if (controller.signal.aborted) return;
      // Replanning never discards the old artwork or starts an image request.
      await update(thumbnailConceptUpdate(work, thumbnail, subject));
      setPrompt(thumbnail.prompt); setPrimary(thumbnail.textOverlay.primary); setSecondary(thumbnail.textOverlay.secondary);
      setInfo('Yangi AI konsept tayyor. Mavjud rasm saqlandi; yangi rasm faqat alohida ruxsat bilan yaratiladi.');
    } finally { cancel.current = null; }
    });
  };
  const makeDraft = () => wrap('thumbnail-draft', async () => {
    const result = newThumbnailDraft(work.idea?.thumbnailText || work.idea?.title || work.script?.title || '');
    await update({ thumbnail: result });
    setInfo('Qo‘lda to‘ldirish uchun reja tayyor.');
  });
  const onFlow = () => {
    if (!thumb || work.thumbnailFlowStarted) return;
    if (!prompt.trim()) { setLocalError('Avval miniatyura promptini kiriting.'); return; }
    if (!window.confirm('Flow’ga bitta miniatyura so‘rovi, video sarlavhasi va kiritilgan obyekt yuboriladi. Kvota yoki to‘lov sarflanishi mumkin. Davom etilsinmi?')) return;
    wrap('thumbnail-flow', async progress => {
      const edited = await saveEdits();
      progress('Flow Bridge tekshirilmoqda…');
      if (!await pingExtension(2000)) throw new Error('Flow Bridge topilmadi. Kengaytma yoki Tampermonkey’ni yoqing, yoki rasmni shu yerda yarating/yuklang.');
      // Eski kengaytma rasmni o‘qiy olmaydi: so‘rov yuborishdan OLDIN to‘xtatamiz, kvota behuda ketmasin.
      const outdated = outdatedChromeBridge();
      if (outdated) throw new Error(outdatedBridgeMessage(outdated));
      // Never automatically repeat an interrupted or ambiguous submission.
      await update({ thumbnailFlowStarted: true });
      let mediaSaved = false;
      let pending: Promise<void> = Promise.resolve();
      const { promise, cancel: stop } = runFlow([{ id: 'thumbnail-1', prompt: thumbnailPromptWithText(edited, { title: work.idea?.title || work.script?.title, subject, style: visualStyle, includeHorrorText: horrorText }), mode: 'image' }], {
        onProgress: p => progress(p.message || 'Flow miniatyura rasmini yaratmoqda…'),
        onMedia: media => {
          if (media.id !== 'thumbnail-1' || media.isVideo || !media.base64 || (media.base64.startsWith('data:') && !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(media.base64))) return;
          const mime = /^image\/(png|jpeg|webp|gif)$/i.test(media.mimeType) ? media.mimeType : 'image/png';
          const data = media.base64.startsWith('data:') ? media.base64 : `data:${mime};base64,${media.base64}`;
          pending = update(thumbnailWithImage(work, edited, data, 'flow'));
          void pending.catch(() => {});
          mediaSaved = true;
        },
      });
      cancel.current = stop;
      try {
        const result = await promise;
        await pending;
        if (!mediaSaved) throw new Error(result.cancelled ? 'Flow to‘xtatildi. Yuborilgan so‘rov takrorlanmaydi; tayyor rasmni olish tugmasini bosing.' : 'Flow’dan rasm olinmadi. Flow oynasini tekshirib, «Flow’dan mavjud rasmlarni olish» tugmasini bosing.');
        setInfo('Flow’dan miniatyura saqlandi.');
      } finally { cancel.current = null; await pending; }
    });
  };
  const recover = () => wrap('thumbnail-recover', async progress => {
    if (!await pingExtension(2000)) throw new Error('Flow Bridge topilmadi. Chrome kengaytmasini yoqing.');
    const chromeVersion = document.querySelector('meta[name="nurauto-flow-extension"]')?.getAttribute('content') ?? null;
    if (!supportsFlowImageRecovery(chromeVersion)) throw new Error('Mavjud rasmlarni olish uchun Chrome Flow Bridge v1.7.0 ni o‘rnating va ikkala sahifani yangilang.');
    setCandidates([]);
    progress('Flow’dagi mavjud rasmlar o‘qilmoqda. Yangi so‘rov yuborilmaydi…');
    const { promise, cancel: stop } = recoverFlowImages(media => setCandidates(prev => [...prev, media]));
    cancel.current = stop;
    try {
      const count = await promise;
      if (!count) throw new Error('Flow’dagi rasmni avtomatik o‘qib bo‘lmadi. Flow oynasida rasm ochiq va tayyor ekanini tekshiring.');
      setInfo(`${count} ta rasm topildi. To‘g‘risini tanlang — eski natija qaysi loyihaga tegishli ekanini avtomatik tasdiqlab bo‘lmaydi.`);
    } finally { cancel.current = null; }
  });
  const useCandidate = (candidate: FlowMedia) => {
    if (!thumb || disabled) return;
    if (!window.confirm('Bu aynan ushbu loyiha uchun yaratilgan miniatyura ekanini tasdiqlaysizmi?')) return;
    wrap('thumbnail-recover-save', async () => {
      const edited = await saveEdits();
      const data = `data:${candidate.mimeType};base64,${candidate.base64}`;
      await update(thumbnailWithImage(work, edited, data, 'flow-recovered'));
      setCandidates([]); setInfo('Tanlangan Flow rasmi shu loyihaga saqlandi.');
    });
  };
  const direct = () => {
    if (!thumb || !prompt.trim()) { setLocalError('Avval miniatyura promptini kiriting.'); return; }
    if (!window.confirm('Prompt, video sarlavhasi va kiritilgan obyekt tashqi rasm xizmatiga yuboriladi. Kvota yoki xizmat cheklovi bo‘lishi mumkin. Davom etilsinmi?')) return;
    wrap('thumbnail-image', async progress => {
      const edited = await saveEdits(); const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 65000); cancel.current = () => controller.abort();
      try {
        progress('Miniatyura rasmi yaratilmoqda…');
        const res = await fetch('/api/image-gen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: thumbnailPromptWithText(edited, { title: work.idea?.title || work.script?.title, subject, style: visualStyle, includeHorrorText: horrorText }) }), signal: controller.signal });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success || !json.data?.imageUrl) throw new Error(json?.message || 'Rasm yaratilmadi.');
        await update(thumbnailWithImage(work, edited, json.data.imageUrl, json.data.provider || 'image'));
        setInfo(json.data.provider === 'cinematic-svg' ? 'AI rasm xizmati ishlamadi: oddiy zaxira dizayn saqlandi, bu haqiqiy AI rasmi emas.' : 'Miniatyura rasmi saqlandi.');
      } catch (e) {
        if (timedOut) throw new Error('Rasm xizmati vaqtida javob bermadi. Flow yoki rasm yuklash usulini sinab ko‘ring.');
        throw e;
      } finally { clearTimeout(timer); cancel.current = null; }
    });
  };
  const upload = (file?: File) => {
    if (!thumb || !file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 15 * 1024 * 1024) { setLocalError('PNG, JPEG, WebP yoki GIF tanlang (15 MB gacha).'); return; }
    if (thumb.imageUrl && !window.confirm('Yangi rasm qo‘shiladi. Oldingi miniatyura saqlab qo‘yiladi. Davom etilsinmi?')) return;
    wrap('thumbnail-upload', async () => {
      const edited = await saveEdits();
      const data = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Rasm o‘qilmadi.')); reader.onerror = () => reject(new Error('Rasm o‘qilmadi.')); reader.readAsDataURL(file); });
      await update(thumbnailWithImage(work, edited, data, 'uploaded'));
      setInfo('Rasm shu ishga saqlandi.');
    });
  };
  const save = () => wrap('thumbnail-save', async () => { await saveEdits(); setInfo('Miniatyura matni va prompti saqlandi.'); });
  const download = async () => {
    if (!thumb) return;
    setLocalError('');
    try { await downloadStudioThumbnail(draft(thumb)); } catch (e) { setLocalError(e instanceof Error ? e.message : 'Miniatyura yuklanmadi.'); }
  };
  // Xabarlar tugmalar yonida chiqadi: bo‘lim boshida bo‘lsa, foydalanuvchi
  // tugmani bosgandan keyin ekranda hech narsa o‘zgarmagandek ko‘rinardi.
  const notices = <div ref={noticeRef} className="space-y-2">
    {localError && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{localError}</p>}
    {info && <p role="status" className="text-sm text-emerald-300">{info}</p>}
    {active && <div role="status" className="space-y-2 rounded-xl border border-yellow-400/20 bg-yellow-400/5 p-3 text-sm text-yellow-100"><p>{progress}</p><p className="text-xs text-gray-400">To‘xtatish brauzerdagi kutishni yakunlaydi; yuborilgan so‘rov tashqi xizmatda davom etishi mumkin.</p><button type="button" className="btn btn-secondary" onClick={() => cancel.current?.()} disabled={!cancel.current}>Miniatyura ishini to‘xtatish</button></div>}
  </div>;
  return <section id="miniatyura" className="scroll-mt-20 space-y-4 rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6" aria-label="Miniatyura">
    <div><p className="text-xs font-bold text-yellow-400">MINIATYURA · SHU ISH JOYIDA</p><h2 className="mt-1 text-lg font-bold text-white">Video muqovasini tayyorlash</h2><p className="mt-1 text-sm text-gray-400">Konsept, rasm, matn va yuklab olish — shu yerda. Mavjud ish va boshqa bo‘limlardagi ma’lumotlar o‘zgarmaydi.</p></div>
    <label className="block text-xs text-gray-300">Miniatyura uslubi<select className={field} value={visualStyle} disabled={disabled} onChange={e => { const style = e.target.value as ThumbnailVisualStyle; setVisualStyle(style); void update({ thumbnailVisualStyle: style }).catch(() => setLocalError('Uslub tanlovini saqlab bo‘lmadi.')); }}><option value="standard">Standart</option><option value="cinematic-horror">Kino uslubidagi 2D Horror</option></select></label>
    {visualStyle === 'cinematic-horror' && <div className="space-y-2 text-xs text-gray-300"><p>Qorong‘i kino sahnasi, ko‘k tun va tabiiy ifodalar. Bu yangi so‘rovlarga qo‘llanadi; eski rasm yoki kiritilgan matn o‘zgarmaydi. Natija AI modeliga bog‘liq.</p><label className="flex items-center gap-2"><input type="checkbox" checked={horrorText} disabled={disabled} onChange={e => { const checked=e.target.checked; setHorrorText(checked); void update({ thumbnailHorrorText: checked }).catch(() => setLocalError('Matn tanlovini saqlab bo‘lmadi.')); }}/>Rasmga kiritilgan yozuvlarni qo‘shish (odatda o‘chiq)</label></div>}
    <label className="block text-xs text-gray-300">Asosiy qahramon yoki muhim obyekt (ixtiyoriy)<input className={field} value={subject} maxLength={300} disabled={disabled} onChange={e => setSubject(e.target.value)} onBlur={() => { if (!disabled && subject !== (work.thumbnailSubject ?? '')) void update({ thumbnailSubject: subject.trim().slice(0, 300) }).catch(() => {}); }} placeholder="Masalan: Jensen Huang, ko‘zoynak va qora kurtka"/></label>
    <p className="text-xs text-gray-400">Video sarlavhasi va bu maydon yangi rasm so‘roviga ham qo‘shiladi: masalan, Coca-Cola mavzusida mahsulotning o‘zi va yorlig‘i so‘raladi. AI tasviri va yozuvini tekshiring; natija kafolatlanmaydi. Mavjud rasm o‘zgarmaydi.</p>
    {!thumb && notices}
    {!thumb ? <div className="space-y-3"><p className="text-sm text-gray-300">AI konsepti tayyorlashingiz yoki prompt va matnni o‘zingiz yozishingiz mumkin.</p><div className="flex flex-wrap gap-2"><button type="button" className="btn btn-primary" disabled={disabled || !work.idea || !work.research || !work.analysis} onClick={concept}>AI konseptini yaratish</button><button type="button" className="btn btn-secondary" disabled={disabled} onClick={makeDraft}>Qo‘lda boshlash</button></div>{(!work.idea || !work.research || !work.analysis) && <p className="text-xs text-gray-400">AI konsept uchun g‘oya va tadqiqot kerak. Qo‘lda boshlash uchun ular shart emas.</p>}</div> : <>
      <p className="text-sm text-gray-300">{thumb.concept}</p>
      <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || !work.idea || !work.research || !work.analysis} onClick={concept}>Mavzuga mos yangi AI konsept</button><p className="text-xs text-gray-400">Eski miniatyura saqlanadi; bu tugma yangi rasm yaratmaydi.</p>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-black/50" style={{ background: `linear-gradient(135deg, ${thumb.colors?.primary || '#111827'}, ${thumb.colors?.secondary || '#1f2937'})` }}>
        {thumb.imageUrl && <img src={thumb.imageUrl} alt="Miniatyura rasmi" className="absolute inset-0 h-full w-full object-cover"/>}
        {!thumb.imageUrl && <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-1 text-xs text-amber-300">Bu hali rasm emas — oldindan ko‘rinish</span>}
      </div>
      {work.thumbnailImageSource === 'cinematic-svg' && <p className="text-xs text-amber-300">Bu AI rasmi emas, xizmat ishlamaganda yaratilgan oddiy zaxira dizayn.</p>}
      <label className="block text-xs text-gray-300">Rasm prompti<textarea className={`${field} min-h-24`} value={prompt} disabled={disabled} onChange={e => setPrompt(e.target.value)} onBlur={() => { if (!disabled) void saveEdits().catch(() => {}); }}/></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-gray-300">AI rasmga yozadigan asosiy matn<input className={field} value={primary} maxLength={120} disabled={disabled} onChange={e => setPrimary(e.target.value)} onBlur={() => { if (!disabled) void saveEdits().catch(() => {}); }}/></label><label className="text-xs text-gray-300">AI rasmga yozadigan qo‘shimcha matn<input className={field} value={secondary} maxLength={120} disabled={disabled} onChange={e => setSecondary(e.target.value)} onBlur={() => { if (!disabled) void saveEdits().catch(() => {}); }}/></label></div>
      <p className="text-xs text-gray-400">{visualStyle === 'cinematic-horror' && !horrorText ? 'Horror uslubida matn hozir rasmga yuborilmaydi; qo‘shish uchun yuqoridagi katakni belgilang. Saqlangan matn qoladi.' : 'Matn yangi rasm so‘rovi bilan AI’ga beriladi; sayt keyin ustiga yozmaydi. AI imlosini tekshiring.'} Mavjud rasm o‘zgarmaydi.</p>
      <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn btn-secondary" disabled={disabled} onClick={save}>Matn va promptni saqlash</button></div>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-primary" disabled={disabled || !!work.thumbnailFlowStarted} onClick={onFlow}>Flow’da miniatyura yaratish</button><button type="button" className="btn btn-secondary" disabled={disabled} onClick={direct}>Shu yerda rasm yaratish</button><label className={`btn btn-secondary ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>Rasm yuklash<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" disabled={disabled} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; upload(file); }}/></label><button type="button" className="btn btn-secondary" disabled={!thumb.imageUrl || disabled} onClick={() => void download()}>PNG yuklab olish</button></div>
      {notices}
      {work.thumbnailFlowStarted && <button type="button" className="btn btn-secondary" disabled={disabled} onClick={recover}>Flow’dan mavjud rasmlarni olish</button>}
      {work.thumbnailFlowStarted && <button type="button" className="btn btn-secondary" disabled={disabled} onClick={() => {
        if (!window.confirm('Yangi Flow so‘rovi yuborishga ruxsat berasizmi? Oldingi so‘rov hali ishlayotgan bo‘lishi mumkin va yangi so‘rov qo‘shimcha kvota yoki xarajat sarflaydi. Mavjud miniatyura saqlanadi.')) return;
        wrap('thumbnail-new-version', async () => { await update({ thumbnailFlowStarted: false }); setInfo('Yangi so‘rovga ruxsat berildi. «Flow’da miniatyura yaratish» tugmasini bosing.'); });
      }}>{thumb.imageUrl ? 'Yangi Flow rasmiga ruxsat berish' : 'Flow’ga qayta yuborishga ruxsat berish'}</button>}
      {work.thumbnailFlowStarted && !thumb.imageUrl && <p className="text-xs text-amber-200">Oldingi Flow so‘rovi tugallanmagan, shuning uchun «Flow’da miniatyura yaratish» tugmasi o‘chiq. Rasm Flow’da tayyor bo‘lsa — «Flow’dan mavjud rasmlarni olish». Yangidan yaratish uchun — «Flow’ga qayta yuborishga ruxsat berish».</p>}
      {candidates.length > 0 && <div className="space-y-2"><p className="text-sm text-amber-200">Flow oynasidan topilgan rasmlar. To‘g‘risini tasdiqlang; eski natija avtomatik aralashtirilmaydi.</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{candidates.map(item => <button key={item.id} type="button" disabled={disabled} onClick={() => useCandidate(item)} className="rounded-lg border border-white/10 p-2 text-left text-xs text-yellow-200"><img src={`data:${item.mimeType};base64,${item.base64}`} className="aspect-video w-full rounded object-cover" alt={`Flow natijasi ${item.id}`}/><span className="mt-1 block">Shu rasmni tanlash</span></button>)}</div></div>}
      {work.thumbnailFlowStarted && <div className="space-y-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200"><p>Flow so‘rovi avtomatik takrorlanmaydi. Yuqoridagi tugma ochiq Flow oynasidagi tayyor rasmlarni yangi generatsiyasiz o‘qiydi. Topilgan rasmlardan ushbu loyihaga tegishlisini tasdiqlang.</p><p>Buning uchun <a className="underline" href={CHROME_BRIDGE_ZIP} download>Chrome kengaytmasi v{CHROME_BRIDGE_VERSION}</a> kerak. Yangilangandan keyin sayt va Flow sahifalarini qayta oching. Rasm o‘qilmasa, mavjud Flow natijasini yo‘qotmang; qo‘lda yuklash zaxira usulidir.</p></div>}
      {!!work.thumbnailVersions?.length && <details className="text-xs text-gray-300"><summary className="cursor-pointer text-yellow-200">Oldingi rasmlar ({work.thumbnailVersions.length})</summary><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{work.thumbnailVersions.map((old, i) => old.imageUrl && <a key={i} href={old.imageUrl} download={`miniatyura-oldingi-${i + 1}`}><img src={old.imageUrl} alt={`Oldingi miniatyura ${i + 1}`} className="aspect-video w-full rounded object-cover"/><span className="text-yellow-300">Asl rasmni yuklab olish</span></a>)}</div></details>}
    </>}
  </section>;
}
