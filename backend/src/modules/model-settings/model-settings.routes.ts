import { Router, type RequestHandler } from 'express';
import { GoogleGenAI } from '@google/genai';
import { authenticate } from '../auth/auth.middleware.js';
import { logger } from '../../utils/logger.js';
import {
  IMAGE_MODEL_FALLBACK_CHAIN,
  getActiveImageModel,
  setActiveImageModel,
} from './model-settings.core.js';


const router = Router();

/** Bir martali test uchun qisqa prompt */
const TEST_PROMPT = 'A simple red circle centered on a plain white background, minimal flat illustration.';

interface GeminiModelInfo {
  name: string;
  supportedGenerationMethods?: string[];
  displayName?: string;
  description?: string;
}

/** Google API'dan rasim generatsiya qila oladigan modellarni jonli olish */
async function fetchImageCapableModels(apiKey: string): Promise<Array<{ name: string; displayName: string; description: string }>> {
  // To'g'ridan-to'g'ri REST so'rovi — SDK'da models.list qulay emas
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(apiKey)}`,
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Model list failed (${res.status}): ${body.substring(0, 200)}`);
  }
  const data = (await res.json()) as { models?: GeminiModelInfo[] };
  return (data.models || [])
    .filter((m) => {
      const name = m.name.replace(/^models\//, '');
      const methods = m.supportedGenerationMethods || [];
      // imageGeneration metodi yoki nomida "image" bo'lgan generateContent modellari
      return (
        methods.includes('imageGeneration') ||
        (methods.includes('generateContent') && /image/i.test(name))
      );
    })
    .map((m) => ({
      name: m.name.replace(/^models\//, ''),
      displayName: m.displayName || m.name.replace(/^models\//, ''),
      description: m.description || '',
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const listModels: RequestHandler = async (_req, res, next) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey) {
      // Kalit yo'q — bepul (Pollinations) rejimi. UI buzilmasin, model ro'yxati bo'sh.
      res.status(200).json({
        success: true,
        data: {
          models: [
            {
              name: 'pollinations/flux',
              displayName: 'Flux (bepul, kalitsiz)',
              description: "Pollinations orqali bepul rasm — API kaliti va billing kerak emas.",
            },
          ],
          activeModel: 'pollinations/flux',
          fallbackChain: ['pollinations/flux'],
          freeMode: true,
        },
      });
      return;
    }

    const [models, active] = await Promise.all([
      fetchImageCapableModels(apiKey),
      Promise.resolve(getActiveImageModel()),
    ]);

    res.status(200).json({
      success: true,
      data: {
        models,
        activeModel: active,
        fallbackChain: IMAGE_MODEL_FALLBACK_CHAIN,
      },
    });
  } catch (error) {
    next(error);
  }
};

const selectModel: RequestHandler = async (req, res) => {
  try {
    const model = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
    if (!model || !/^[a-z0-9.\-]+$/i.test(model)) {
      res.status(400).json({ success: false, message: 'Invalid model name' });
      return;
    }

    setActiveImageModel(model);

    res.status(200).json({
      success: true,
      data: { activeModel: model },
      message: `Model tanlandi: ${model}`,
    });
  } catch (error) {
    logger.error('Model select error:', error);
    res.status(500).json({ success: false, message: 'Model tanlashda xatolik' });
  }
};

const testModel: RequestHandler = async (req, res) => {
  const model = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
  if (!model || !/^[a-z0-9.\-]+$/i.test(model)) {
    res.status(400).json({ success: false, message: 'Invalid model name' });
    return;
  }

  const startTime = Date.now();
  try {
    const apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey) {
      res.status(500).json({ success: false, message: 'GEMINI_API_KEY not configured' });
      return;
    }

    const genAI = new GoogleGenAI({ apiKey });
    const response = await genAI.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ text: TEST_PROMPT }] }],
      config: { responseModalities: ['IMAGE'] },
    });

    const imagePart = response.candidates?.[0]?.content?.parts?.find((part: any) => part.inlineData);
    if (!imagePart?.inlineData?.data) {
      res.status(200).json({
        success: false,
        message: 'Model javobida rasm bo"lmadi (balki bu model rasm generatsiyani qo"llamaydi)',
        data: { model, ok: false, responseTimeMs: Date.now() - startTime },
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Test muvaffaqiyatli: ${model}`,
      data: {
        model,
        ok: true,
        mimeType: imagePart.inlineData.mimeType || 'image/png',
        sizeBytes: (imagePart.inlineData.data as string).length,
        responseTimeMs: Date.now() - startTime,
      },
    });
  } catch (error) {
    const responseTimeMs = Date.now() - startTime;
    const message = error instanceof Error ? error.message : String(error);
    logger.warn(`Model test failed for ${model}:`, message);
    res.status(200).json({
      success: false,
      message: `Test xato: ${message.substring(0, 200)}`,
      data: { model, ok: false, responseTimeMs },
    });
  }
};

/**
 * GET /model-settings/models      — jonli ro'yxat + aktiv model
 * POST /model-settings/select     — aktiv modelni almashtirish { model }
 * POST /model-settings/test       — modelni test qilish { model }
 */
router.get('/models', authenticate, listModels);
router.post('/select', authenticate, selectModel);
router.post('/test', authenticate, testModel);

export default router;
