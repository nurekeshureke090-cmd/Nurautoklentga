/** Read-only Flow review: no generation and no automatic assignment to scenes. */
import type { FlowMedia } from '@/lib/flow-extension';
export type FlowCandidate = FlowMedia & { label?: number };

export async function mediaHash(base64: string): Promise<string> {
  const raw = base64.startsWith('data:') ? base64.slice(base64.indexOf(',') + 1) : base64;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function supportsFlowResume(version: string | null): boolean {
  const m = version?.match(/^(\d+)\.(\d+)\.(\d+)$/);
  return !!m && (+m[1]! > 1 || (+m[1]! === 1 && +m[2]! >= 18));
}
export function reviewFlowImages(knownHashes: string[], handlers: { onProgress?: (message: string) => void; onCandidate?: (media: FlowCandidate) => void } = {}, offset = 0): { promise: Promise<number>; cancel: () => void } {
  const jobId = `resume-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  let cancel = () => {};
  const promise = new Promise<number>((resolve, reject) => {
    let done = false, count = 0;
    const seen = new Set<string>();
    const cleanup = () => { window.removeEventListener('message', onMessage); clearTimeout(timer); };
    const fail = (message: string) => { if (done) return; done = true; cleanup(); reject(new Error(message)); };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const msg = event.data as { source?: string; jobId?: string; type?: string; id?: string; label?: number; base64?: string; mimeType?: string; message?: string; error?: string };
      if (msg?.source !== 'nurauto-ext') return;
      if (msg.type === 'DISCONNECTED' && !msg.jobId) { fail('Flow Bridge aloqasi uzildi. Topilgan rasmlarni tekshiring; saqlangan rasmlar o‘zgarmagan.'); return; }
      if (msg.jobId !== jobId) return;
      if (msg.type === 'CANDIDATE' && msg.id && !seen.has(msg.id) && count < 12 && msg.base64 && msg.base64.length <= 21 * 1024 * 1024 && /^image\/(png|jpeg|webp|gif)$/i.test(msg.mimeType ?? '')) {
        seen.add(msg.id); count++;
        handlers.onCandidate?.({ id: msg.id, mimeType: msg.mimeType!, base64: msg.base64, isVideo: false, label: msg.label });
      } else if (msg.type === 'PROGRESS' && msg.message) handlers.onProgress?.(msg.message);
      else if (msg.type === 'DONE') { if (done) return; done = true; cleanup(); resolve(count); }
      else if (msg.type === 'ERROR' || msg.type === 'DISCONNECTED') fail(msg.error || 'Flow rasmlari o‘qilmadi.');
    };
    const timer = setTimeout(() => { window.postMessage({ source: 'nurauto', type: 'CANCEL', jobId }, '*'); fail('Flow’dan rasm olish vaqtida tugamadi.'); }, 10 * 60 * 1000);
    window.addEventListener('message', onMessage);
    cancel = () => { window.postMessage({ source: 'nurauto', type: 'CANCEL', jobId }, '*'); fail('To‘xtatildi.'); };
    window.postMessage({ source: 'nurauto', type: 'RESUME_REVIEW', jobId, knownHashes, offset }, '*');
  });
  return { promise, cancel: () => cancel() };
}
