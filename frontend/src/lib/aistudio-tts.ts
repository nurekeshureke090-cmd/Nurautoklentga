/**
 * Google AI Studio voice through the Chrome extension (no API key).
 *
 * Like Flow images: the site asks the NurAuto Flow Bridge extension (≥ 1.19.0),
 * which opens aistudio.google.com/generate-speech in the user's own Chrome,
 * clicks "Create new dialog", types the style + text, picks the voice, presses Run and sends the audio back.
 */

import { extensionVersion } from '@/lib/flow-extension';
import { GEMINI_STYLES, type GeminiStyle } from '@/lib/gemini-tts';

export const AISTUDIO_BRIDGE_VERSION = '1.19.0';
export const AISTUDIO_BACKGROUND_BRIDGE_VERSION = '1.19.0';
export const AISTUDIO_BODI_BRIDGE_VERSION = '1.19.0';
export const AISTUDIO_BACKGROUND_ZIP = `/extension/nurauto-flow-extension-v${AISTUDIO_BACKGROUND_BRIDGE_VERSION}.zip`;
export function aiStudioBackgroundReady(): boolean {
  const v = extensionVersion();
  return !!v && /^\d+\.\d+\.\d+$/.test(v) && versionAtLeast(v, AISTUDIO_BACKGROUND_BRIDGE_VERSION);
}

function versionAtLeast(version: string, min: string): boolean {
  const a = version.split('.').map(Number), b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x > y; }
  return true;
}

/** True when the Chrome extension that can drive AI Studio is on this page. */
export function aiStudioBridgeReady(): boolean {
  const v = extensionVersion();
  return !!v && /^\d+\.\d+\.\d+$/.test(v) && versionAtLeast(v, AISTUDIO_BRIDGE_VERSION);
}

export function aiStudioBridgeMessage(): string {
  const v = extensionVersion();
  return v
    ? `Chrome’dagi NurAuto kengaytmasi eski (v${v}). Google AI Studio ovozi uchun v${AISTUDIO_BRIDGE_VERSION} kerak: Sozlamalar yoki Studio’dagi kengaytma havolasidan yangisini yuklab, chrome://extensions da eskisini o‘chirib, yangisini o‘rnating va sahifani yangilang.`
    : `Google AI Studio ovozi Chrome kengaytmasi orqali ishlaydi (Flow kabi). NurAuto Flow Bridge v${AISTUDIO_BRIDGE_VERSION} ni o‘rnating va sahifani yangilang.`;
}

export interface AiStudioAudio { id: string; bytes: Uint8Array; mimeType: string; voiceSelected: boolean }

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Speak each item in AI Studio, one by one. Resolves with every audio, rejects on
 * the first error (already-received audio stays available through onItem).
 */
export function aiStudioSpeak(
  items: Array<{ id: string; text: string }>,
  opts: { voice: string; style?: GeminiStyle | string; background?: boolean; onProgress?: (msg: string, done: number, total: number) => void; onItem?: (a: AiStudioAudio) => void; signal?: AbortSignal },
): Promise<AiStudioAudio[]> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') { reject(new Error('Brauzer kerak.')); return; }
    if (!aiStudioBridgeReady()) { reject(new Error(aiStudioBridgeMessage())); return; }
    if (opts.voice === 'Bodi' && !versionAtLeast(extensionVersion() || '0.0.0', AISTUDIO_BODI_BRIDGE_VERSION)) {
      reject(new Error('Bodi uchun NurAuto Chrome kengaytmasi v1.19.0 kerak. Yangi kengaytmani o‘rnating va sayt hamda AI Studio sahifalarini yangilang.')); return;
    }
    if (opts.background && !aiStudioBackgroundReady()) { reject(new Error(`Fonda ovoz uchun NurAuto kengaytmasi v${AISTUDIO_BACKGROUND_BRIDGE_VERSION} kerak.`)); return; }
    const jobId = `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const style = opts.style ? ((GEMINI_STYLES as Record<string, string>)[opts.style] ?? opts.style) : GEMINI_STYLES.narrator;
    const got: AiStudioAudio[] = [];
    let settled = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const armTimeout = () => {
      if (!opts.background) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => finish(new Error('AI Studio javobi kelmadi. Oynadagi natijani tekshiring; so‘rov avtomatik takrorlanmadi.')), 600_000);
    };
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      if (idleTimer) clearTimeout(idleTimer);
      window.removeEventListener('message', onMessage);
      opts.signal?.removeEventListener('abort', onAbort);
      if (err) reject(err); else resolve(got);
    };
    const onAbort = () => {
      window.postMessage({ source: 'nurauto', type: 'CANCEL', jobId }, window.location.origin);
      finish(new DOMException('Bekor qilindi', 'AbortError') as unknown as Error);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const d = event.data as { source?: string; jobId?: string; type?: string; [k: string]: unknown };
      if (!d || d.source !== 'nurauto-ext' || d.jobId !== jobId) return;
      armTimeout();
      if (d.type === 'TTS_PROGRESS') opts.onProgress?.(String(d.message ?? ''), Number(d.done) || 0, Number(d.total) || items.length);
      else if (d.type === 'TTS_ITEM' && typeof d.base64 === 'string' && typeof d.id === 'string') {
        const audio = { id: d.id, bytes: b64ToBytes(d.base64), mimeType: typeof d.mimeType === 'string' ? d.mimeType : 'audio/wav', voiceSelected: d.voiceSelected !== false };
        got.push(audio); opts.onItem?.(audio);
      } else if (d.type === 'TTS_DONE') finish();
      else if (d.type === 'TTS_ERROR' || d.type === 'ERROR' || d.type === 'DISCONNECTED') finish(new Error(typeof d.error === 'string' ? d.error : 'Kengaytma bilan aloqa uzildi.'));
    };
    if (opts.signal?.aborted) { onAbort(); return; }
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    window.addEventListener('message', onMessage);
    armTimeout();
    window.postMessage({ source: 'nurauto', type: 'TTS_START', jobId, items, voice: opts.voice, style, ...(opts.background ? { background: true } : {}) }, window.location.origin);
  });
}

/** Duration of any audio the browser can decode (AI Studio returns WAV). */
export async function audioDurationSec(bytes: Uint8Array, mimeType: string): Promise<number> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeType }));
  try {
    return await new Promise<number>((resolve, reject) => {
      const a = new Audio();
      a.preload = 'metadata';
      a.onloadedmetadata = () => (Number.isFinite(a.duration) ? resolve(a.duration) : reject(new Error('duration')));
      a.onerror = () => reject(new Error('Audio o‘qilmadi.'));
      a.src = url;
    });
  } finally { URL.revokeObjectURL(url); }
}
