import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { clientForRequest, gatewaySelection, GatewayError } from '../ai/experiential.client.js';
import { hasTextAiKey, resolveTextAiKey } from '../ai/ai-keys.js';
import { ZodError } from 'zod';
import { VideoIdeaService } from './video-ideas.service.js';
import { CompetitorIdeaInput, generateCompetitorIdea } from './competitor-idea.js';
import { GeminiClient, AIProviderTimeout } from '../ai/gemini.client.js';
import { VideoIdeaSchema, type ResearchResult } from './video-ideas.types.js';
import { logger } from '../../utils/logger.js';
import { normalizeAnalysis } from '../ai/normalize-analysis.js';
import { loadAudienceDirection } from '../youtube/channel-direction.service.js';

const geminiClient = new GeminiClient({
  apiKey: process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || '',
  model: process.env.MODEL || 'gemini-2.5-flash',
});

const videoIdeaService = new VideoIdeaService(geminiClient);

export class VideoIdeaController {
  competitorIdea: RequestHandler = async (req, res): Promise<void> => {
    try {
      if (!(req as any).user) { res.status(401).json({ success: false, message: 'Authentication required' }); return; }
      const parsed = CompetitorIdeaInput.safeParse(req.body);
      if (!parsed.success) { res.status(400).json({ success: false, message: 'Tadqiqot ma’lumotlari noto‘g‘ri formatda.' }); return; }
      const input = parsed.data;
      const selected = gatewaySelection(req);
      if (!selected && !hasTextAiKey((req as any).user?.id ?? (req as any).user?.userId)) {
        res.status(503).json({ success: false, message: 'Matn AI xizmati sozlanmagan yoki o‘chirilgan. Sozlamalardagi AI kaliti va xizmat holatini tekshiring.' }); return;
      }
      const userId = (req as any).user?.id ?? (req as any).user?.userId;
      const configuredClient = selected ? geminiClient : new GeminiClient({ apiKey: resolveTextAiKey(userId), model: process.env.MODEL || 'gemini-2.5-flash' });
      const data = await generateCompetitorIdea(clientForRequest(req, configuredClient), input);
      res.json({ success: true, data });
    } catch (error) {
      if (error instanceof GatewayError) { res.status(error.status).json({ success: false, message: error.message }); return; }
      if (error instanceof AIProviderTimeout) { res.status(504).json({ success: false, message: error.message }); return; }
      if (error instanceof ZodError) {
        res.status(502).json({ success: false, message: 'AI javobi noto‘g‘ri formatda. Qayta urinib ko‘ring.' }); return;
      }
      const message = error instanceof Error ? error.message.toLowerCase() : '';
      if (/quota|rate.limit|429|402|resource_exhausted/.test(message)) { res.status(429).json({ success: false, message: 'AI limiti tugagan yoki xizmat band. Biroz kuting yoki AI sozlamalarini tekshiring.' }); return; }
      if (/api.?key|unauthenticated|permission.denied|\b401\b|\b403\b/.test(message)) { res.status(503).json({ success: false, message: 'AI xizmatiga ruxsat berilmadi. AI kalitini tekshiring.' }); return; }
      res.status(502).json({ success: false, message: 'AI xizmati g‘oyani qaytara olmadi. AI sozlamalarini tekshirib qayta urinib ko‘ring; tadqiqot saqlanadi.' });
    }
  };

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

      const selected = gatewaySelection(req);
      if (!selected && !hasTextAiKey((req as any).user?.id ?? (req as any).user?.userId)) {
        logger.error('GEMINI_API_KEY is not configured');
        res.status(500).json({
          success: false,
          message: "Bepul AI zaxirasi o'chirilgan. Uni yoqish uchun FREE_TEXT_FALLBACK=false ni olib tashlang, yoki GEMINI_API_KEY (aistudio.google.com/apikey) qo'shing.",
        });
        return;
      }

      const userId = Number(user.id ?? user.userId);
      const direction = Number.isInteger(userId) ? loadAudienceDirection(userId) : null;
      const result = await (selected ? new VideoIdeaService(clientForRequest(req, geminiClient)) : videoIdeaService).generateIdeas({
        research: validatedData.research as unknown as ResearchResult,
        analysis: normalizeAnalysis(validatedData.analysis),
      }, direction?.tags ?? []);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error generating video ideas:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof GatewayError) { res.status(error.status).json({ success: false, message: error.message }); return; }
      if (error instanceof AIProviderTimeout) { res.status(504).json({ success: false, code: 'AI_PROVIDER_TIMEOUT', message: error.message }); return; }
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