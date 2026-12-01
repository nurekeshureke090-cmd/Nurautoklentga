import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { hasTextAiKey } from '../ai/ai-keys.js';
import { ZodError } from 'zod';
import { VideoIdeaService } from './video-ideas.service.js';
import { GeminiClient } from '../ai/gemini.client.js';
import { VideoIdeaSchema, type AIAnalysisResponse, type ResearchResult } from './video-ideas.types.js';
import { logger } from '../../utils/logger.js';

function normalizeAnalysis(raw: Record<string, unknown>): AIAnalysisResponse {
  const text = (value: unknown) => typeof value === 'string' ? value : '';
  const list = (value: unknown) => Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 20) : typeof value === 'string' && value.trim() ? [value] : [];
  return {
    marketSummary: text(raw.marketSummary),
    successfulPatterns: list(raw.successfulPatterns),
    avoidPatterns: list(raw.avoidPatterns),
    contentGaps: list(raw.contentGaps),
    recommendedDirection: text(raw.recommendedDirection),
    audienceProfile: text(raw.audienceProfile),
    confidence: typeof raw.confidence === 'number' && Number.isFinite(raw.confidence) ? raw.confidence : 0,
  };
}

const geminiClient = new GeminiClient({
  apiKey: process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || '',
  model: process.env.MODEL || 'gemini-2.5-flash',
});

const videoIdeaService = new VideoIdeaService(geminiClient);

export class VideoIdeaController {
  scoreIdeas: RequestHandler = async (req, res): Promise<void> => {
    try {
      const data = VideoIdeaSchema.parse(req.body);
      if (!Array.isArray(req.body.ideas) || req.body.ideas.length > 10) {
        res.status(400).json({ success: false, message: 'G‘oyalar noto‘g‘ri formatda.' });
        return;
      }
      const result = videoIdeaService.prepareIdeas({
        research: data.research as unknown as ResearchResult,
        analysis: normalizeAnalysis(data.analysis),
      }, req.body.ideas);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({ success: false, message: error instanceof ZodError ? 'Tadqiqot ma’lumotlari to‘liq emas.' : 'AI yaroqli g‘oyalar qaytarmadi.' });
    }
  };

  generateIdeas: RequestHandler = async (
    req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const user = (req as any).user;
      if (!user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required',
        });
        return;
      }

      const validatedData = VideoIdeaSchema.parse(req.body);

      if (!validatedData.research) {
        res.status(400).json({
          success: false,
          message: 'Research data is required',
        });
        return;
      }

      if (!validatedData.analysis) {
        res.status(400).json({
          success: false,
          message: 'Analysis data is required',
        });
        return;
      }

      if (!hasTextAiKey((req as any).user?.id ?? (req as any).user?.userId)) {
        logger.error('GEMINI_API_KEY is not configured');
        res.status(500).json({
          success: false,
          message: "Bepul AI zaxirasi o'chirilgan. Uni yoqish uchun FREE_TEXT_FALLBACK=false ni olib tashlang, yoki GEMINI_API_KEY (aistudio.google.com/apikey) qo'shing.",
        });
        return;
      }

      const result = await videoIdeaService.generateIdeas({
        research: validatedData.research as unknown as ResearchResult,
        analysis: normalizeAnalysis(validatedData.analysis),
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error generating video ideas:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof ZodError) {
        res.status(400).json({ success: false, message: 'Tadqiqot ma’lumotlari to‘liq emas. Tadqiqotni qayta bajaring.' });
        return;
      }
      const message = error instanceof Error ? error.message.toLowerCase() : '';
      const code = message.includes('bepul matn xizmati') || message.includes('bepul matn xizmatiga') ? 'POLLINATIONS_UNAVAILABLE' : undefined;
      if (/quota|rate.limit|429|402|resource_exhausted/.test(message)) {
        res.status(429).json({ success: false, code, message: 'AI xizmatining limiti tugagan yoki xizmat band. Biroz kutib qayta urinib ko‘ring; davom etsa AI kalitini sozlang.' });
        return;
      }
      if (/api.?key|unauthenticated|permission.denied|\b401\b|\b403\b/.test(message)) {
        // Provider authentication is not a site-login failure.
        res.status(503).json({ success: false, code, message: 'AI xizmatiga ruxsat berilmadi. Sozlamalarda AI kalitini tekshiring.' });
        return;
      }
      if (/timeout|timed out|abort/.test(message)) {
        res.status(504).json({ success: false, code, message: 'AI xizmati vaqtida javob bermadi. Qayta urinib ko‘ring.' });
        return;
      }
      if (/json|no ideas|valid ideas/.test(message)) {
        res.status(502).json({ success: false, message: 'AI to‘liq g‘oya javobini qaytarmadi. Qayta urinib ko‘ring.' });
        return;
      }
      if (/fetch|network|ulanib bo.lmadi|\b503\b|\b502\b/.test(message)) {
        res.status(503).json({ success: false, code, message: 'AI xizmatiga ulanib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.' });
        return;
      }
      res.status(500).json({ success: false, code, message: 'Video g‘oyalarni yaratib bo‘lmadi. Tadqiqotni yangilab qayta urinib ko‘ring.' });
    }
  };
}