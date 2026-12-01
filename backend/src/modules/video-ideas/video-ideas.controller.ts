import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { hasTextAiKey } from '../ai/ai-keys.js';
import { ZodError } from 'zod';
import { VideoIdeaService } from './video-ideas.service.js';
import { GeminiClient } from '../ai/gemini.client.js';
import { VideoIdeaSchema } from './video-ideas.types.js';
import { logger } from '../../utils/logger.js';

const geminiClient = new GeminiClient({
  apiKey: process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || '',
  model: process.env.MODEL || 'gemini-2.5-flash',
});

const videoIdeaService = new VideoIdeaService(geminiClient);

export class VideoIdeaController {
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
        research: validatedData.research,
        analysis: validatedData.analysis,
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

      if (error instanceof Error) {
        if (error.message.includes('API key')) {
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
            message: 'Failed to generate valid ideas. Please try again.',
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
        message: 'Failed to generate video ideas. Please try again later.',
      });
    }
  };
}