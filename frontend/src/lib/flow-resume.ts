/**
 * «Flow’dan qolgan rasmlarni olish» — Flow’ga hech narsa yubormaydi.
 *
 * Chrome Flow Bridge 1.5.0+ ochiq Flow oynasidagi barcha natijalarni
 * (suhbat panelidagi yig‘ilgan «Показать все» va galereyani aylantirib)
 * o‘qiydi, saytda bor rasmlarni xesh bo‘yicha chiqarib tashlaydi va
 * qolganlarini yetishmayotgan kadrlarga tartib bilan biriktiradi.
 */
import type { FlowMedia } from '@/lib/flow-extension';

const PAGE = 'nurauto';
const EXT = 'nurauto-ext';

/** Kengaytma ham xuddi shunday hisoblaydi: base64 matnining SHA-256 xeshi. */
export async function mediaHash(base64: string): Promise<string> {
  const raw = base64.startsWith('data:') ? base64.slice(base64.indexOf(',') + 1) : base64;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function supportsFlowResume(version: string | null): boolean {
  const match = version?.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return false;
  const [, a, b] = match.map(Number);
  return a! > 1 || (a === 1 && b! >= 5);
}

export function resumeFlowImages(
  missingIds: string[],
  knownHashes: string[],
  handlers: { onProgress?: (message: string) => void; onMedia?: (media: FlowMedia) => void } = {},
): { promise: Promise<number>; cancel: () => void } {
  const jobId = `resume-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  let cancel = () => {};
  const promise = new Promise<number>((resolve, reject) => {
    let done = false;
    let count = 0;
    const allowed = new Set(missingIds);
    const cleanup = () => { window.removeEventListener('message', onMessage); clearTimeout(timer); };
    const fail = (message: string) => { if (done) return; done = true; cleanup(); reject(new Error(message)); };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const msg = event.data as { source?: string; jobId?: string; type?: string; id?: string; base64?: string; mimeType?: string; message?: string; error?: string };
      if (msg?.source !== EXT || msg.jobId !== jobId) return;
      if (msg.type === 'ITEM' && msg.id && allowed.has(msg.id) && msg.base64 && /^image\/(png|jpeg|webp|gif)$/i.test(msg.mimeType ?? '')) {
        allowed.delete(msg.id);
        count++;
        handlers.onMedia?.({ id: msg.id, mimeType: msg.mimeType!, base64: msg.base64, isVideo: false });
      } else if (msg.type === 'PROGRESS' && msg.message) {
        handlers.onProgress?.(msg.message);
      } else if (msg.type === 'DONE') {
        if (done) return; done = true; cleanup(); resolve(count);
      } else if (msg.type === 'ERROR' || msg.type === 'DISCONNECTED') {
        fail(msg.error || 'Flow rasmlari o‘qilmadi.');
      }
    };
    const timer = setTimeout(() => {
      window.postMessage({ source: PAGE, type: 'CANCEL', jobId }, '*');
      fail('Flow’dan rasm olish vaqtida tugamadi. Flow oynasini tekshiring.');
    }, 10 * 60 * 1000);
    window.addEventListener('message', onMessage);
    cancel = () => { window.postMessage({ source: PAGE, type: 'CANCEL', jobId }, '*'); fail('To‘xtatildi.'); };
    window.postMessage({ source: PAGE, type: 'RESUME', jobId, ids: missingIds, knownHashes }, '*');
  });
  return { promise, cancel: () => cancel() };
}
