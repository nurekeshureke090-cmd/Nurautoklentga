import { GoogleGenAI } from '@google/genai';
import { logger } from '../../utils/logger.js';
import { getDatabase } from '../../database/index.js';
import { getSetting, setSetting } from '../../database/settings.js';

const ACTIVE_IMAGE_MODEL_KEY = 'active_image_model';

/** Agar aktiv model o'chib qolsa, qaysi tartibda fallback qilinadi */
export const IMAGE_MODEL_FALLBACK_CHAIN = [
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
];

/** DB'da saqlangan aktiv model, bo'lmasa .env yoki default */
export function getActiveImageModel(): string {
  try {
    const stored = getSetting(getDatabase(), ACTIVE_IMAGE_MODEL_KEY);
    if (stored) return stored;
  } catch (e) {
    logger.warn('Failed to read active image model from DB:', e);
  }
  return process.env.IMAGE_MODEL || 'gemini-2.5-flash-image';
}

export function setActiveImageModel(model: string): void {
  setSetting(getDatabase(), ACTIVE_IMAGE_MODEL_KEY, model);
  logger.info(`Active image model set to: ${model}`);
}

/** Xato model yo'qligi (404 / NOT_FOUND) tufaylimi? */
export function isModelUnavailableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /\b404\b|NOT_FOUND|is not found for API version|is not supported/i.test(msg);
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
