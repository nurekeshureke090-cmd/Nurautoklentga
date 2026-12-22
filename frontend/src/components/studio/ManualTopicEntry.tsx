'use client';

import React, { useRef, useState } from 'react';
import { manualTitleIdea } from '@/lib/manual-topic';

/** A title is saved only on explicit click; selecting it never calls an AI service. */
export default function ManualTopicEntry({ disabled, onContinue }: { disabled: boolean; onContinue: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);
  const submit = async () => {
    if (disabled || active.current) return;
    let normalized: string;
    try { normalized = manualTitleIdea(title).title; }
    catch (e) { setError(e instanceof Error ? e.message : 'Sarlavha noto‘g‘ri.'); return; }
    active.current = true; setBusy(true); setError('');
    try { await onContinue(normalized); }
    catch (e) { setError(e instanceof Error ? e.message : 'Yangi ish saqlanmadi.'); }
    finally { active.current = false; setBusy(false); }
  };
  return <section className="space-y-3 rounded-xl border border-violet-400/30 bg-violet-400/5 p-4" aria-label="O‘z g‘oyangizni kiriting">
    <h3 className="font-semibold text-white">O‘z video g‘oyangiz bormi?</h3>
    <label className="block text-xs text-gray-300">Video sarlavhasi<input aria-label="Video sarlavhasi" className="field-input mt-1 block w-full" type="text" maxLength={200} value={title} disabled={disabled || busy} onChange={e => { setTitle(e.target.value); setError(''); }} placeholder="Masalan: The History of the Silk Road"/></label>
    <p className="text-xs text-gray-400">Yangi alohida ish yaratiladi. Sarlavha bo‘yicha AI ssenariysini keyingi bosqichda tasdiqlab boshlaysiz; mavjud ishlar saqlanadi. Bu yo‘lda YouTube tahlili o‘tkazilmaydi, faktlarni mustaqil tekshiring.</p>
    <button type="button" className="btn btn-secondary" disabled={disabled || busy || !title.trim()} onClick={() => void submit()}>Shu sarlavha bilan davom etish →</button>
    {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
  </section>;
}
