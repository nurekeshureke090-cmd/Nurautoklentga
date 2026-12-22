'use client';

import React, { useState } from 'react';
import { CHROME_BRIDGE_VERSION, CHROME_BRIDGE_ZIP, pingExtension, type FlowMedia } from '@/lib/flow-extension';
import { mediaHash, reviewFlowImages, supportsFlowResume, type FlowCandidate } from '@/lib/flow-resume';
import type { StudioWork } from '@/lib/unified-studio';

/** Read-only recovery: each candidate is previewed and explicitly assigned by the user. */
export default function StudioFlowResume({ work, disabled, onMedia, onReuse, onComplete }: {
  work: StudioWork; disabled: boolean; onMedia: (items: FlowMedia[]) => Promise<void>; onReuse: (sourceId: string, targetId: string) => Promise<void>; onComplete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [candidates, setCandidates] = useState<FlowCandidate[]>([]);
  const [page, setPage] = useState(0);
  const [slots, setSlots] = useState<Record<string, string>>({});
  const [reuseSource, setReuseSource] = useState('');
  const [reuseTarget, setReuseTarget] = useState('');
  const prompts = work.prompts ?? [];
  const missing = prompts.filter(p => !work.media.some(m => m.id === p.id && m.base64 && !m.isVideo));
  const saved = prompts.flatMap((prompt, index) => {
    const media = work.media.find(m => m.id === prompt.id && m.base64 && !m.isVideo && /^image\/(png|jpeg|webp|gif)$/i.test(m.mimeType));
    return media ? [{ prompt, media, index }] : [];
  });
  const selectedSource = saved.find(item => item.media.id === reuseSource);
  const selectedTarget = missing.find(item => item.id === reuseTarget);
  if (!work.flowStarted || work.image || !missing.length) return null;

  const run = async (offset = 0) => {
    setPage(offset);
    setBusy(true); setError(''); setMessage('Flow Bridge tekshirilmoqda…'); setCandidates([]); setSlots({});
    try {
      if (!await pingExtension(2000)) throw new Error('Flow Bridge topilmadi. Chrome kengaytmasini yoqing.');
      const version = document.querySelector('meta[name="nurauto-flow-extension"]')?.getAttribute('content') ?? null;
      if (!supportsFlowResume(version)) throw new Error(`Buning uchun Chrome Flow Bridge v${CHROME_BRIDGE_VERSION} kerak. Kengaytmani yangilab, sayt va Flow sahifalarini qayta oching.`);
      const knownHashes: string[] = [];
      const storedMedia = work.media.filter(m => m.base64);
      for (let i = 0; i < storedMedia.length; i++) {
        knownHashes.push(await mediaHash(storedMedia[i]!.base64));
        if ((i + 1) % 10 === 0) setMessage(`Saqlangan rasmlar tekshirilmoqda: ${i + 1}/${storedMedia.length}`);
      }
      const { promise } = reviewFlowImages(knownHashes, { onProgress: setMessage, onCandidate: item => setCandidates(prev => [...prev, item]) }, offset);
      const count = await promise;
      setMessage(count ? `${count} ta nomzod topildi. Rasmlar va kadrlarni o‘zingiz tekshirib tanlang.` : 'Yangi nomzod topilmadi. Flow’da to‘g‘ri loyiha ochiq ekanini tekshiring yoki rasmlarni qo‘lda yuklang.');
    } catch (e) { setMessage(''); setError(e instanceof Error ? e.message : 'Flow rasmlari o‘qilmadi.'); }
    finally { setBusy(false); }
  };
  const save = async (candidate: FlowCandidate) => {
    const id = slots[candidate.id];
    if (!id || !missing.some(p => p.id === id) || busy || disabled) return;
    const index = prompts.findIndex(p => p.id === id) + 1;
    if (!window.confirm(`Ushbu rasm aynan ${index}-kadr ekanini tasdiqlaysizmi? Mavjud rasmlar o‘zgarmaydi.`)) return;
    setBusy(true); setError('');
    try {
      await onMedia([{ id, base64: candidate.base64, mimeType: candidate.mimeType, isVideo: false }]);
      setCandidates(prev => prev.filter(c => c.id !== candidate.id));
      setPage(0);
      setMessage(`${index}-kadr saqlandi. ${missing.length - 1} ta qoldi.`);
      if (missing.length === 1) await onComplete();
    } catch (e) { setError(e instanceof Error ? e.message : 'Rasm saqlanmadi; avvalgi rasmlar saqlangan.'); }
    finally { setBusy(false); }
  };
  const reuse = async () => {
    if (!selectedSource || !selectedTarget || busy || disabled) return;
    const targetIndex = prompts.findIndex(p => p.id === selectedTarget.id) + 1;
    if (!window.confirm(`${selectedSource.index + 1}-kadrdagi rasm ${targetIndex}-kadrda ham ishlatiladi. Bu asl yetishmayotgan rasm emas; manba rasm o‘zgarmaydi. Davom etilsinmi?`)) return;
    setBusy(true); setError('');
    try {
      await onReuse(selectedSource.media.id, selectedTarget.id);
      setReuseTarget('');
      setMessage(`${targetIndex}-kadrga mavjud rasm saqlandi. ${missing.length - 1} ta qoldi.`);
      if (missing.length === 1) await onComplete();
    } catch (e) { setError(e instanceof Error ? e.message : 'Rasm saqlanmadi; avvalgi rasmlar saqlangan.'); }
    finally { setBusy(false); }
  };
  return <div className="space-y-2">
    <button className="btn btn-primary" disabled={disabled || busy} onClick={() => void run(0)}>{busy ? 'Tekshirilmoqda…' : `Flow’dan qolgan ${missing.length} ta rasmni qidirish`}</button>
    <p className="text-xs text-gray-400">Yangi rasm yaratilmaydi. Topilganlarni o‘zingiz kadrga biriktirasiz; mavjud rasmlar almashtirilmaydi. <a className="text-yellow-300 underline" href={CHROME_BRIDGE_ZIP} download>Flow Bridge v{CHROME_BRIDGE_VERSION}</a></p><p className="text-xs text-amber-200">ZIP’ni eski kengaytmaning ayni papkasiga ochib fayllarni almashtiring; chrome://extensions sahifasida yangilash belgisini bosing. Kengaytmani yoki brauzer ma’lumotlarini o‘chirmang. Keyin sayt va shu Flow loyihasini yangilang.</p>
    {message && <p role="status" className="text-xs text-yellow-200">{message}</p>}{error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    {saved.length > 0 && <details className="space-y-3 rounded-lg border border-yellow-400/30 bg-yellow-400/5 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-yellow-200">Bor rasmdan foydalanish</summary>
      <p className="text-xs text-gray-300">Bu yangi rasm yaratmaydi. Saqlangan rasmning nusxasi siz tanlagan bo‘sh kadrga qo‘yiladi; asl rasm qoladi. U yetishmayotgan asl rasm emas — mosligini o‘zingiz tekshiring.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-gray-300">Qaysi saqlangan rasmdan foydalanish<select aria-label="Qaysi saqlangan rasmdan foydalanish" className="mt-1 w-full rounded bg-black p-2 text-xs text-white" value={reuseSource} disabled={disabled || busy} onChange={e => setReuseSource(e.target.value)}><option value="">Saqlangan rasmni tanlang</option>{saved.map(item => <option key={item.media.id} value={item.media.id}>{item.index + 1}-kadr · {item.prompt.prompt.slice(0, 90)}</option>)}</select></label>
        <label className="text-xs text-gray-300">Qaysi bo‘sh kadrga qo‘yish<select aria-label="Qaysi bo‘sh kadrga qo‘yish" className="mt-1 w-full rounded bg-black p-2 text-xs text-white" value={reuseTarget} disabled={disabled || busy} onChange={e => setReuseTarget(e.target.value)}><option value="">Yetishmayotgan kadrni tanlang</option>{missing.map(item => <option key={item.id} value={item.id}>{prompts.indexOf(item) + 1}-kadr · {item.prompt.slice(0, 90)}</option>)}</select></label>
      </div>
      {selectedSource && <div className="grid gap-2 sm:grid-cols-2"><img src={selectedSource.media.base64.startsWith('data:') ? selectedSource.media.base64 : `data:${selectedSource.media.mimeType};base64,${selectedSource.media.base64}`} alt={`${selectedSource.index + 1}-kadrdagi tanlangan rasm`} className="aspect-video w-full rounded object-cover"/><div className="space-y-2 text-xs text-gray-300"><p><strong>Tanlangan rasm:</strong> {selectedSource.index + 1}-kadr</p><p>{selectedSource.prompt.prompt}</p>{selectedTarget && <p><strong>Bo‘sh kadr:</strong> {prompts.indexOf(selectedTarget) + 1} · {selectedTarget.prompt}</p>}</div></div>}
      <button className="btn btn-secondary btn-sm" disabled={disabled || busy || !selectedSource || !selectedTarget} onClick={() => void reuse()}>Tanlangan bor rasmni qo‘llash</button>
    </details>}
    {candidates.length > 0 && <div className="space-y-2"><p className="text-xs text-amber-200">Nomzodlarda boshqa yoki takror rasmlar bo‘lishi mumkin. Flow raqami taxminiy; tanlashdan oldin rasm va kadr promptini tekshiring. Bir sahifada ko‘pi bilan 12 ta ko‘rsatiladi.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{candidates.map(c => <div key={c.id} className="space-y-2 rounded-lg border border-white/10 p-2"><img src={`data:${c.mimeType};base64,${c.base64}`} alt={`Flow nomzodi ${c.id}`} className="aspect-video w-full rounded object-cover"/><p className="text-xs text-gray-300">Nomzod {c.id}{c.label ? ` · Flow belgisi #${c.label} (tekshiring)` : ''}</p><select className="w-full rounded bg-black p-2 text-xs text-white" value={slots[c.id] ?? ''} disabled={disabled || busy} onChange={e => setSlots(prev => ({ ...prev, [c.id]: e.target.value }))}><option value="">Yetishmayotgan kadrni tanlang</option>{missing.map(p => <option key={p.id} value={p.id}>{prompts.indexOf(p) + 1}-kadr · {p.prompt.slice(0, 90)}</option>)}</select><button className="btn btn-secondary btn-sm" disabled={disabled || busy || !slots[c.id]} onClick={() => void save(c)}>Shu kadrga saqlash</button></div>)}</div>{candidates.length === 12 && <button className="btn btn-secondary btn-sm" disabled={disabled || busy} onClick={() => void run(page + 12)}>Keyingi nomzodlar</button>}</div>}
  </div>;
}
