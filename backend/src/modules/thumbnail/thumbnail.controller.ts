import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { hasTextAiKey } from '../ai/ai-keys.js';
import { clientForRequest, gatewaySelection, GatewayError } from '../ai/experiential.client.js';
import { normalizeAnalysis } from '../ai/normalize-analysis.js';
import { ZodError } from 'zod';
import { ThumbnailService } from './thumbnail.service.js';
import { GeminiClient, AIProviderTimeout } from '../ai/gemini.client.js';
import { ThumbnailRequestSchema } from './thumbnail.types.js';
import { logger } from '../../utils/logger.js';

const geminiClient = new GeminiClient({
  apiKey: process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || '',
  model: process.env.MODEL || 'gemini-2.5-flash',
});

const thumbnailService = new ThumbnailService(geminiClient);

export class ThumbnailController {
  generateThumbnail: RequestHandler = async (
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

      const validatedData = ThumbnailRequestSchema.parse(req.body);

      if (!validatedData.idea) {
        res.status(400).json({
          success: false,
          message: 'Idea is required',
        });
        return;
      }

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

      // Matn (Groq — bepul), rasm (Pollinations — bepul). Gemini bo'lsa sifatliroq.
      const selected = gatewaySelection(req);
      if (!selected && !hasTextAiKey((req as any).user?.id ?? (req as any).user?.userId)) {
        logger.warn('AI kaliti yo\'q — bepul zaxira rejimida davom etiladi');
      }

      const result = await (selected ? new ThumbnailService(clientForRequest(req, geminiClient)) : thumbnailService).generateThumbnail({
        idea: validatedData.idea,
        research: validatedData.research,
        analysis: normalizeAnalysis(validatedData.analysis),
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error generating thumbnail:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof GatewayError) { res.status(error.status).json({ success: false, message: error.message }); return; }
      if (error instanceof AIProviderTimeout) { res.status(504).json({ success: false, code: 'AI_PROVIDER_TIMEOUT', message: error.message }); return; }
      if (error instanceof Error) {
        if (error.message.includes('API key')) {
          res.status(503).json({
            success: false,
            message: 'AI xizmatiga ruxsat berilmadi. AI sozlamalarini tekshiring.',
          });
          return;
        }

        if (error.message.includes('quota') || error.message.includes('429')) {
          res.status(429).json({
            success: false,
            message: 'API quota exceeded. Please try again later.',
          });
          return;
        }

        if (error.message.includes('timeout')) {
          res.status(504).json({
            success: false,
            message: 'Request timeout. Please try again.',
          });
          return;
        }

        if (error.message.includes('JSON')) {
          res.status(500).json({
            success: false,
            message: 'Failed to generate valid thumbnail. Please try again.',
          });
          return;
        }

        // zod v4: ZodError.message obyekt dumpi — instanceof bilan tekshiramiz
        if (error instanceof ZodError) {
          res.status(400).json({
            success: false,
            message: 'Invalid request data.',
          });
          return;
        }
      }

      res.status(500).json({
        success: false,
        message: 'Miniatyura konsepti yaratilmadi. AI xizmatini tekshirib qayta urinib ko‘ring; mavjud rasmlar saqlangan.',
      });
    }
  };
}