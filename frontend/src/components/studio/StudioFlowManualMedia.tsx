'use client';

import React, { useState } from 'react';
import type { FlowMedia } from '@/lib/flow-extension';
import type { StudioWork } from '@/lib/unified-studio';
import { FLOW_IMPORT_TYPES, MAX_FLOW_IMPORT_BYTES } from '@/lib/flow-manual-media';

/** Manual recovery, never sends prompts or changes Flow. */
export default function StudioFlowManualMedia({ work, disabled, onAdd, allowBeforeFlow = false }: { work: StudioWork; disabled: boolean; allowBeforeFlow?: boolean; onAdd: (item: FlowMedia) => Promise<void> }) {
  const [id, setId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileKey, setFileKey] = useState(0);
  const missing = (work.prompts ?? []).filter(p => !work.media.some(m => m.id === p.id));
  const selected = missing.find(p => p.id === id);
  if ((!work.flowStarted && !allowBeforeFlow) || work.image || !missing.length) return null;
  const add = async () => {
    if (disabled || busy || !selected || !file) return;
    const mime = file.type.toLowerCase();
    if (!(FLOW_IMPORT_TYPES as readonly string[]).includes(mime) || !file.size || file.size > MAX_FLOW_IMPORT_BYTES) { setError('PNG, JPEG, WebP, GIF, MP4 yoki WebM tanlang (ko‘pi bilan 50 MB).'); return; }
    if (!window.confirm(`“${file.name}” tanlangan kadrga qo‘shiladi: ${selected.prompt.slice(0, 120)}. Mavjud media almashtirilmaydi. Davom etilsinmi?`)) return;
    setBusy(true); setError('');
    try {
      const data = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Fayl o‘qilmadi.')); reader.onerror = () => reject(new Error('Fayl o‘qilmadi.')); reader.readAsDataURL(file); });
      await onAdd({ id: selected.id, mimeType: mime, base64: data, isVideo: mime.startsWith('video/') });
      setId(''); setFile(null); setFileKey(n => n + 1);
    } catch (e) { setError(e instanceof Error ? e.message : 'Fayl saqlanmadi.'); }
    finally { setBusy(false); }
  };
  return <div className="space-y-2 rounded-lg border border-white/10 p-3">
    <h3 className="text-sm font-semibold text-white">Tayyor video yoki rasmni qo‘shish</h3>
    <p className="text-xs text-gray-400">Bo‘sh kadrni va unga mos yuklab olingan faylni tanlang. Bu Flow’da yangi generatsiya boshlamaydi. Tartibni keyin tekshiring.</p>
    <label className="block text-xs text-gray-300">Bo‘sh kadr<select aria-label="Bo‘sh kadr" value={id} disabled={disabled || busy} onChange={e => setId(e.target.value)} className="mt-1 w-full rounded bg-black/40 p-2 text-white"><option value="">Kadrni tanlang</option>{missing.map(p => <option key={p.id} value={p.id}>{(work.prompts?.findIndex(q => q.id === p.id) ?? 0) + 1}-kadr · {p.prompt.slice(0, 100)}</option>)}</select></label>
    <label className="block text-xs text-gray-300">Video yoki rasm (50 MB gacha)<input key={fileKey} aria-label="Video yoki rasm fayli" type="file" accept={FLOW_IMPORT_TYPES.join(',')} disabled={disabled || busy} onChange={e => { setFile(e.target.files?.[0] ?? null); setError(''); }} className="mt-1 block w-full text-sm" /></label>
    <button type="button" className="btn btn-secondary" disabled={disabled || busy || !selected || !file} onClick={() => void add()}>Tanlangan kadrga qo‘shish</button>
    {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
  </div>;
}
