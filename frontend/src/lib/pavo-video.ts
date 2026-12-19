/**
 * Free video through Pavo AI (app.pavo-ai.work) driven by the Chrome extension (≥ 1.9.0).
 *
 * The extension runs Pavo in a minimized window (invisible to the customer), retries
 * each clip up to 3 times and sends the mp4 back. Clips Pavo cannot make are reported
 * as failed so the caller can fall back to Google Flow Veo.
 */

import { CHROME_BRIDGE_ZIP, extensionVersion } from '@/lib/flow-extension';

export const PAVO_BRIDGE_VERSION = '1.9.0';

function versionAtLeast(version: string, min: string): boolean {
  const a = version.split('.').map(Number), b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x > y; }
  return true;
}

/** True when the Chrome extension that can drive Pavo AI is on this page. */
export function pavoBridgeReady(): boolean {
  const v = extensionVersion();
  return !!v && /^\d+\.\d+\.\d+$/.test(v) && versionAtLeast(v, PAVO_BRIDGE_VERSION);
}

export function pavoBridgeMessage(): string {
  const v = extensionVersion();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return v
    ? `Chrome’dagi NurAuto kengaytmasi eski (v${v}). Pavo AI videosi uchun v${PAVO_BRIDGE_VERSION} kerak: ${origin}${CHROME_BRIDGE_ZIP} ni yuklab, chrome://extensions da eskisini o‘chirib, yangisini o‘rnating va sahifani yangilang.`
    : `Pavo AI videosi Chrome kengaytmasi orqali ishlaydi. NurAuto Flow Bridge v${PAVO_BRIDGE_VERSION} ni o‘rnating (${origin}${CHROME_BRIDGE_ZIP}) va sahifani yangilang.`;
}

export interface PavoClip { id: string; bytes: Uint8Array; mimeType: string }
export interface PavoResult { clips: PavoClip[]; failed: { id: string; error: string }[]; loginRequired?: boolean }

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function pavoGenerateVideos(
  items: { id: string; prompt: string }[],
  opts: {
    aspect?: '16:9' | '9:16' | '1:1';
    /** Isolated window with a single submission; requires extension 1.13+. */
    isolate?: boolean;
    itemTimeoutMs?: number;
    onProgress?: (msg: string, done: number, total: number) => void;
    onItem?: (c: PavoClip) => void;
    onFailed?: (id: string, error: string) => void;
    signal?: AbortSignal;
  } = {},
): Promise<PavoResult> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') { reject(new Error('Brauzer kerak.')); return; }
    if (!pavoBridgeReady()) { reject(new Error(pavoBridgeMessage())); return; }
    if (opts.isolate && !versionAtLeast(extensionVersion() || '', '1.13.0')) { reject(new Error('Xavfsiz Pavo hook uchun kengaytma v1.13.0 kerak.')); return; }
    const jobId = `pavo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const clips: PavoClip[] = [];
    const failed: { id: string; error: string }[] = [];
    const watchdogMs = (opts.itemTimeoutMs ?? 420000) + 120000;
    let accepted = false;
    let settled = false;
    let acceptTimer: ReturnType<typeof setTimeout> | undefined;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      settled = true;
      window.removeEventListener('message', onMessage);
      opts.signal?.removeEventListener('abort', onAbort);
      if (acceptTimer) clearTimeout(acceptTimer);
      if (idleTimer) clearTimeout(idleTimer);
    };
    const fail = (err: Error) => { if (settled) return; cleanup(); reject(err); };
    const finish = (loginRequired?: boolean) => {
      if (settled) return;
      cleanup();
      resolve(loginRequired ? { clips, failed, loginRequired: true } : { clips, failed });
    };
    const armIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => fail(new Error('Pavo AI uzoq vaqt javob bermadi. Kengaytma va Pavo sahifasini tekshiring.')), watchdogMs);
    };
    function onAbort() {
      window.postMessage({ source: 'nurauto', type: 'CANCEL', jobId }, window.location.origin);
      fail(new DOMException('Bekor qilindi', 'AbortError') as unknown as Error);
    }
    function onMessage(event: MessageEvent) {
      if (event.source !== window) return;
      const d = event.data as { source?: string; jobId?: string; type?: string; [k: string]: unknown };
      if (!d || d.source !== 'nurauto-ext' || d.jobId !== jobId) return;
      armIdle();
      if (d.type === 'PAVO_ACCEPTED') {
        accepted = true;
        if (acceptTimer) { clearTimeout(acceptTimer); acceptTimer = undefined; }
      } else if (d.type === 'PAVO_PROGRESS') {
        opts.onProgress?.(String(d.message ?? ''), Number(d.done) || 0, Number(d.total) || items.length);
      } else if (d.type === 'PAVO_ITEM' && typeof d.base64 === 'string' && typeof d.id === 'string') {
        const clip = { id: d.id, bytes: b64ToBytes(d.base64), mimeType: typeof d.mimeType === 'string' ? d.mimeType : 'video/mp4' };
        clips.push(clip); opts.onItem?.(clip);
      } else if (d.type === 'PAVO_ITEM_FAILED' && typeof d.id === 'string') {
        const error = typeof d.error === 'string' ? d.error : 'Pavo video bermadi.';
        failed.push({ id: d.id, error }); opts.onFailed?.(d.id, error);
      } else if (d.type === 'PAVO_DONE') {
        finish();
      } else if (d.type === 'PAVO_ERROR' && d.login) {
        const have = new Set([...clips.map((c) => c.id), ...failed.map((f) => f.id)]);
        for (const it of items) if (!have.has(it.id)) { failed.push({ id: it.id, error: 'login' }); opts.onFailed?.(it.id, 'login'); }
        finish(true);
      } else if (d.type === 'PAVO_ERROR' || d.type === 'ERROR' || d.type === 'DISCONNECTED') {
        fail(new Error(typeof d.error === 'string' ? d.error : 'Kengaytma bilan aloqa uzildi.'));
      }
    }
    if (opts.signal?.aborted) { onAbort(); return; }
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    window.addEventListener('message', onMessage);
    acceptTimer = setTimeout(() => { if (!accepted) fail(new Error('Kengaytma javob bermadi. Chrome kengaytmasini yangilab, sahifani qayta oching.')); }, 15000);
    armIdle();
    window.postMessage({ source: 'nurauto', type: 'PAVO_START', jobId, items, aspect: opts.aspect ?? '16:9', itemTimeoutMs: opts.itemTimeoutMs, ...(opts.isolate ? {isolate:true} : {}) }, window.location.origin);
  });
}
