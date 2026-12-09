'use client';

import { useState } from 'react';
import { pingExtension, type FlowMedia } from '@/lib/flow-extension';
import { mediaHash, resumeFlowImages, supportsFlowResume } from '@/lib/flow-resume';
import type { StudioWork } from '@/lib/unified-studio';

/**
 * Flow ishi uzilib, bir qism rasmlar saytga kelmay qolganda: ochiq Flow
 * oynasidan qolganlarini yangi so‘rovsiz olib, yetishmayotgan kadrlarga qo‘shadi.
 */
export default function StudioFlowResume({ work, disabled, onMedia, onComplete }: {
  work: StudioWork;
  disabled: boolean;
  onMedia: (items: FlowMedia[]) => Promise<void>;
  onComplete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const prompts = work.prompts ?? [];
  const missing = prompts.filter((p) => !work.media.some((m) => m.id === p.id && m.base64 && !m.isVideo));
  if (!work.flowStarted || work.image || !missing.length) return null;

  const run = async () => {
    setBusy(true); setError(''); setMessage('Flow Bridge tekshirilmoqda…');
    try {
      if (!await pingExtension(2000)) throw new Error('Flow Bridge topilmadi. Chrome kengaytmasini yoqing.');
      const version = document.querySelector('meta[name="nurauto-flow-extension"]')?.getAttribute('content') ?? null;
      if (!supportsFlowResume(version)) throw new Error('Buning uchun Chrome Flow Bridge v1.5.0 kerak. Kengaytmani yangilab, sayt va Flow sahifalarini qayta oching.');
      const knownHashes = await Promise.all(work.media.filter((m) => m.base64).map((m) => mediaHash(m.base64)));
      const received: FlowMedia[] = [];
      const { promise } = resumeFlowImages(missing.map((p) => p.id), knownHashes, {
        onProgress: setMessage,
        onMedia: (m) => { received.push(m); },
      });
      const count = await promise;
      if (received.length) await onMedia(received);
      if (count < missing.length) throw new Error(`${count} ta rasm olindi, yana ${missing.length - count} ta kerak. Flow oynasini tekshiring yoki qolganini qo‘lda qo‘shing.`);
      setMessage('Barcha rasmlar olindi.');
      await onComplete();
    } catch (e) {
      setMessage('');
      setError(e instanceof Error ? e.message : 'Flow rasmlari o‘qilmadi.');
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-1">
      <button className="btn btn-primary" disabled={disabled || busy} onClick={() => void run()}>
        {busy ? 'Flow’dan olinmoqda…' : `Flow’dan qolgan ${missing.length} ta rasmni olish`}
      </button>
      <p className="text-xs text-gray-400">Flow’ga yangi so‘rov yuborilmaydi: ochiq Flow oynasidagi tayyor rasmlar (shu jumladan «Показать все» ichidagilar) o‘qiladi.</p>
      {message && <p className="text-xs text-yellow-200">{message}</p>}
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
