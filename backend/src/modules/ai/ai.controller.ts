import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { hasTextAiKey } from './ai-keys.js';
import { ZodError } from 'zod';
import { AIService } from './ai.service.js';
import { GeminiClient } from './gemini.client.js';
import { AIAnalysisSchema } from './ai.types.js';
import { logger } from '../../utils/logger.js';

// Gemini Client
const geminiClient = new GeminiClient({
  apiKey: process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || '',
  model: process.env.MODEL || 'gemini-2.5-flash',
});

const aiService = new AIService(geminiClient);

export class AIController {
  analyzeResearch: RequestHandler = async (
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

      const validatedData = AIAnalysisSchema.parse(req.body);

      if (!hasTextAiKey((req as any).user?.id ?? (req as any).user?.userId)) {
        logger.error('GEMINI_API_KEY is not configured');
        res.status(500).json({
          success: false,
          message: "Bepul AI zaxirasi o'chirilgan. Uni yoqish uchun FREE_TEXT_FALLBACK=false ni olib tashlang, yoki GEMINI_API_KEY (aistudio.google.com/apikey) qo'shing.",
        });
        return;
      }

      const result = await aiService.analyzeResearch(validatedData.research);

      res.status(200).json({
        success: true,
        data: {
          analysis: result.analysis,
          metrics: {
            responseTime: result.metrics.responseTime,
            totalTokens: result.metrics.totalTokens,
            promptTokens: result.metrics.promptTokens,
            responseTokens: result.metrics.responseTokens,
            model: result.metrics.model,
          },
        },
      });
    } catch (error) {
      logger.error('AI analysis error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof Error) {
        // zod v4: ZodError.message obyekt dumpi — instanceof bilan tekshirish kerak
        if (error instanceof ZodError) {
          res.status(400).json({
            success: false,
            message: 'Invalid request data.',
          });
          return;
        }

        if (error.message.includes('API key') || error.message.includes('apiKey')) {
          res.status(401).json({
            success: false,
            message: 'Invalid API key. Please check your GEMINI_API_KEY.',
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
            message: 'Failed to parse AI response. Please try again.',
          });
          return;
        }

        if (error.message.includes('Zod')) {
          res.status(400).json({
            success: false,
            message: 'Invalid request data.',
          });
          return;
        }
      }

      res.status(500).json({
        success: false,
        message: 'AI analysis failed. Please try again later.',
      });
    }
  };
}