/**
 * NurAuto Flow Bridge kengaytmasi bilan aloqa.
 *
 * Kengaytma flow.google.com'ni avtomatlashtiradi: promptni yozadi,
 * Generate bosadi, natijani qaytaradi. Hech qanday API kalit yoki
 * billing kerak emas — mijozning o'z Flow krediti ishlatiladi.
 */

const PAGE = 'nurauto';
const EXT = 'nurauto-ext';

export const EXTENSION_NAME = 'NurAuto Flow Bridge';

export interface FlowItem {
  id: string;
  prompt: string;
  mode: 'image' | 'video';
}

export interface FlowProgress {
  phase: 'preparing' | 'generating' | 'uploading' | 'done' | 'error';
  current: number;
  total: number;
  batchSize: number;
  message: string;
}

export interface FlowMedia {
  id: string;
  mimeType: string;
  base64: string;
  isVideo: boolean;
}

export interface FlowRunResult {
  media: FlowMedia[];
  errors: Array<{ id: string; error: string }>;
  cancelled: boolean;
}

interface ExtMessage {
  source: string;
  type: string;
  jobId?: string;
  version?: string;
  done?: number;
  total?: number;
  batchSize?: number;
  message?: string;
  id?: string;
  mimeType?: string;
  base64?: string;
  isVideo?: boolean;
  error?: string;
  stats?: { done: number; total: number; cancelled: boolean };
}

function post(msg: Record<string, unknown>): void {
  window.postMessage({ source: PAGE, ...msg }, window.location.origin);
}

/**
 * Kengaytma o'rnatilganini tekshirish.
 * Bridge sahifaga <meta name="nurauto-flow-extension"> qo'yadi.
 */
export function isExtensionInstalled(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('meta[name="nurauto-flow-extension"]'));
}

/** Kengaytma versiyasi (o'rnatilmagan bo'lsa null) */
export function extensionVersion(): string | null {
  if (typeof document === 'undefined') return null;
  const meta = document.querySelector('meta[name="nurauto-flow-extension"]');
  return meta?.getAttribute('content') ?? null;
}

/**
 * Kengaytmani ping qilish — haqiqatan javob berishini tekshiradi.
 * `timeoutMs` ichida javob kelmasa false.
 */
export function pingExtension(timeoutMs = 2000): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);

  return new Promise((resolve) => {
    let settled = false;

    const onMessage = (event: MessageEvent<ExtMessage>) => {
      if (event.source !== window) return;
      if (event.data?.source !== EXT) return;
      if (event.data.type !== 'PONG' && event.data.type !== 'READY') return;
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      resolve(true);
    };

    window.addEventListener('message', onMessage);
    post({ type: 'PING' });

    setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      resolve(false);
    }, timeoutMs);
  });
}

/**
 * Promptlarni Flow'da generatsiya qilish.
 *
 * Kengaytma 20 talik batchda boshlaydi; Flow kredit/limit haqida xabar
 * bersa avtomatik 8 talikka, keyin yarmiga tushadi. Natijalar oqim
 * tarzida keladi — har bir kadr tayyor bo'lishi bilan `onMedia` chaqiriladi.
 */
export function runFlow(
  items: FlowItem[],
  handlers: {
    onProgress?: (p: FlowProgress) => void;
    onMedia?: (m: FlowMedia) => void;
  } = {}
): { promise: Promise<FlowRunResult>; cancel: () => void } {
  const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const media: FlowMedia[] = [];
  const errors: Array<{ id: string; error: string }> = [];

  let cancel = () => { /* replaced below */ };

  const promise = new Promise<FlowRunResult>((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Brauzer muhiti kerak'));
      return;
    }

    let finished = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
    };

    const finish = (cancelled: boolean) => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve({ media, errors, cancelled });
    };

    const fail = (error: string) => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error(error));
    };

    const onMessage = (event: MessageEvent<ExtMessage>) => {
      if (event.source !== window) return;
      const msg = event.data;
      if (!msg || msg.source !== EXT) return;
      if (msg.jobId && msg.jobId !== jobId) return;

      switch (msg.type) {
        case 'PROGRESS':
          handlers.onProgress?.({
            phase: 'generating',
            current: msg.done ?? 0,
            total: msg.total ?? items.length,
            batchSize: msg.batchSize ?? 20,
            message: msg.message ?? '',
          });
          break;

        case 'ITEM': {
          if (!msg.id || !msg.base64) break;
          const item: FlowMedia = {
            id: msg.id,
            mimeType: msg.mimeType ?? 'image/png',
            base64: msg.base64,
            isVideo: Boolean(msg.isVideo),
          };
          media.push(item);
          handlers.onMedia?.(item);
          break;
        }

        case 'ITEM_ERROR':
          if (msg.id) errors.push({ id: msg.id, error: msg.error ?? 'Noma\'lum xato' });
          break;

        case 'DONE':
          finish(Boolean(msg.stats?.cancelled));
          break;

        case 'ERROR':
          fail(msg.error ?? 'Kengaytma xatosi');
          break;

        case 'DISCONNECTED':
          fail('Kengaytma uzildi');
          break;
      }
    };

    window.addEventListener('message', onMessage);

    cancel = () => {
      post({ type: 'CANCEL', jobId });
      finish(true);
    };

    handlers.onProgress?.({
      phase: 'preparing',
      current: 0,
      total: items.length,
      batchSize: 20,
      message: 'Flow ochilmoqda...',
    });

    post({ type: 'START', jobId, items });
  });

  return { promise, cancel: () => cancel() };
}
