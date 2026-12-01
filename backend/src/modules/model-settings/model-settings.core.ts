import { GoogleGenAI } from '@google/genai';
import { logger } from '../../utils/logger.js';
import { getDatabaseSafe } from '../../database/resilient.js';
import { getSetting, setSetting } from '../../database/settings.js';

const ACTIVE_IMAGE_MODEL_KEY = 'active_image_model';

/** Agar aktiv model o'chib qolsa, qaysi tartibda fallback qilinadi */
export const IMAGE_MODEL_FALLBACK_CHAIN = [
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
];

/** DB mavjud bo'lmasa (serverless) — sozlamalar .env dan olinadi */
function db() {
  return getDatabaseSafe();
}

/** DB'da saqlangan aktiv model, bo'lmasa .env yoki default */
export function getActiveImageModel(): string {
  try {
    const conn = db();
    const stored = conn ? getSetting(conn, ACTIVE_IMAGE_MODEL_KEY) : null;
    if (stored) return stored;
  } catch (e) {
    logger.warn('Failed to read active image model from DB:', e);
  }
  return process.env.IMAGE_MODEL || 'gemini-2.5-flash-image';
}

export function setActiveImageModel(model: string): void {
  const conn = db();
  if (!conn) {
    logger.warn('DB yo‘q — aktiv model faqat joriy jarayonda qo‘llanadi');
    return;
  }
  setSetting(conn, ACTIVE_IMAGE_MODEL_KEY, model);
  logger.info(`Active image model set to: ${model}`);
}

/** Xato model yo'qligi (404 / NOT_FOUND) tufaylimi? */
export function isModelUnavailableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /\b404\b|NOT_FOUND|is not found for API version|is not supported/i.test(msg);
}

/**
 * BEPUL rasm generatsiyasi — API kaliti ham, billing ham kerak emas.
 *
 * Pollinations (image.pollinations.ai) Flux modelini ochiq URL orqali beradi:
 *   GET https://image.pollinations.ai/prompt/{prompt}?width=..&height=..&seed=..&model=flux
 *
 * Cheklovlar: anonim so'rovlar ~15 soniyada 1 ta, suv belgisi bo'lishi mumkin.
 * Gemini kaliti bo'lsa u ustuvor (sifatliroq), bu esa zaxira — ya'ni ilova
 * hech qachon "kalit yo'q" deb to'xtab qolmaydi.
 */
const POLLINATIONS_BASE = 'https://image.pollinations.ai/prompt';

function imageSizeFromAspect(aspect?: string): { width: number; height: number } {
  switch (aspect) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '3:4':
      return { width: 768, height: 1024 };
    default:
      return { width: 1024, height: 1024 };
  }
}

/** Javobdan kutish vaqtini olish: Retry-After sarlavhasi yoki tanadagi "Retry after 37s" */
async function retryDelayMs(res: Response): Promise<number> {
  const header = res.headers.get('retry-after');
  if (header) {
    const secs = Number(header);
    if (Number.isFinite(secs) && secs > 0) return Math.min(secs, 90) * 1000;
  }

  try {
    const body = await res.clone().text();
    const m = /retry\s+after\s+(\d+)\s*s/i.exec(body);
    if (m) return Math.min(Number(m[1]), 90) * 1000;
  } catch {
    // tana o'qilmadi — standart kutish
  }

  return 45_000;
}

/**
 * Pollinations rasm so'rovi, bepul tarif limitini hisobga olgan holda.
 * 402/429 kelsa server aytgan vaqtni kutib qayta urinadi.
 */
async function fetchImageWithRateLimit(url: string, attempts = 3): Promise<Response> {
  let last: Response | null = null;

  for (let i = 0; i < attempts; i++) {
    let res: Response;
    try {
      res = await fetch(url, {
        // rasm generatsiyasi sekin bo'lishi mumkin
        signal: AbortSignal.timeout(180_000),
        headers: { accept: 'image/*' },
      });
    } catch (err) {
      throw new Error(
        `Bepul rasm xizmatiga ulanib bo'lmadi (${err instanceof Error ? err.message : String(err)})`,
      );
    }

    if (res.ok) return res;
    if (res.status !== 402 && res.status !== 429) return res;

    last = res;
    if (i === attempts - 1) break;

    const wait = await retryDelayMs(res);
    logger.info('Bepul rasm limiti — kutilmoqda', { soniya: Math.round(wait / 1000), urinish: i + 1 });
    await new Promise((r) => setTimeout(r, wait));
  }

  return last as Response;
}

export async function generateImageFree(
  prompt: string,
  aspectRatio?: string,
): Promise<{ imageData: string; mimeType: string; model: string }> {
  const { width, height } = imageSizeFromAspect(aspectRatio);
  const seed = Math.floor(Math.random() * 1_000_000);
  const params = new URLSearchParams({
    width: String(width),
    height: String(height),
    seed: String(seed),
    model: process.env.FREE_IMAGE_MODEL || 'flux',
    nologo: 'true',
    referrer: 'nurauto',
  });
  const url = `${POLLINATIONS_BASE}/${encodeURIComponent(prompt.slice(0, 900))}?${params.toString()}`;

  // Pollinations bepul tarifida IP boshiga ~45 soniyada 1 so'rov (402/429).
  // Bitta rasmdan ko'pini yaratish uchun limitni kutib qayta urinamiz,
  // aks holda ikkinchi kadrdayoq butun generatsiya to'xtab qolardi.
  const res = await fetchImageWithRateLimit(url);

  if (!res.ok) {
    throw new Error(`Bepul rasm xizmati ${res.status} qaytardi`);
  }

  const mimeType = res.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
  if (!mimeType.startsWith('image/')) {
    throw new Error(`Bepul rasm xizmati rasm o'rniga "${mimeType}" qaytardi`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength < 1000) {
    throw new Error('Bepul rasm xizmati bo\'sh javob qaytardi');
  }

  logger.info('Bepul rasm generatsiyasi (Pollinations)', {
    model: params.get('model'),
    size: `${width}x${height}`,
    bytes: buf.byteLength,
  });

  return {
    imageData: `data:${mimeType};base64,${buf.toString('base64')}`,
    mimeType,
    model: `pollinations/${params.get('model')}`,
  };
}

/**
 * Rasm generatsiya qilish — aktiv modeldan boshlab, 404 bo'lsa zanjir bo'ylab
 * keyingi modelga avtomatik o'tadi. Qaytaradi: rasm + qaysi model ishlatilgani.
 */
export async function generateImageWithFallback(
  apiKey: string,
  prompt: string,
): Promise<{ imageData: string; mimeType: string; model: string }> {
  const tried = new Set<string>();
  const activeModel = getActiveImageModel();
  const candidates = [activeModel, ...IMAGE_MODEL_FALLBACK_CHAIN].filter((m) => {
    if (tried.has(m)) return false;
    tried.add(m);
    return true;
  });

  let lastError: unknown;

  for (const model of candidates) {
    try {
      const genAI = new GoogleGenAI({ apiKey });
      const response = await genAI.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: { responseModalities: ['IMAGE'] },
      });

      const imagePart = response.candidates?.[0]?.content?.parts?.find(
        (part: any) => part.inlineData,
      );

      if (!imagePart?.inlineData?.data) {
        throw new Error('No image data in response');
      }

      const mimeType = imagePart.inlineData.mimeType || 'image/png';

      if (model !== activeModel) {
        logger.warn(`Image model fallback: "${activeModel}" failed, used "${model}" instead`);
      }

      return {
        imageData: `data:${mimeType};base64,${imagePart.inlineData.data}`,
        mimeType,
        model,
      };
    } catch (error) {
      lastError = error;
      if (!isModelUnavailableError(error)) {
        // Model mavjud, lekin boshqa xato (rate limit, network...) — fallback ma'nosiz
        throw error;
      }
      logger.warn(`Image model "${model}" unavailable (404), trying next...`);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All image models failed');
}
