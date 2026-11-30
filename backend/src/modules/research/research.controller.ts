import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ResearchService } from './research.service.js';
import { AnalyzeNicheSchema } from './research.types.js';
import { logger } from '../../utils/logger.js';

const researchService = new ResearchService();

export class ResearchController {
  /**
   * GET /research/niches
   * Get all available niches
   */
  getNiches: RequestHandler = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const niches = researchService.getNiches();

      res.status(200).json({
        success: true,
        data: niches,
      });
    } catch (error) {
      logger.error('Error getting niches:', error);
      next(error);
    }
  };

  /**
   * POST /research/analyze
   * Analyze a niche
   */
  analyzeNiche: RequestHandler = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // Validate request
      const validatedData = AnalyzeNicheSchema.parse(req.body);

      // Check if user is authenticated
      const user = (req as any).user;
      if (!user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required',
        });
        return;
      }

      // Check if YouTube is connected
      // (Service will handle this)

      // Run research
      try {
        const result = await researchService.analyzeNiche(validatedData.niche);

        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (serviceError: any) {
        // YouTube ulanmagan bo'lsa — 500 emas, tushunarli 400 xato qaytaramiz
        if (serviceError?.message?.includes('No YouTube account')) {
          res.status(400).json({
            success: false,
            code: 'YOUTUBE_NOT_CONNECTED',
            message: "Avval YouTube kanalingizni ulang (1-qadam).",
          });
          return;
        }
        throw serviceError;
      }
    } catch (error) {
      // zod v4: ZodError.message obyekt dumpi — instanceof bilan 400 qaytaramiz
      if (error instanceof ZodError) {
        res.status(400).json({
          success: false,
          message: 'Niche tanlanmagan yoki noto\'g\'ri.',
        });
        return;
      }
      logger.error('Error analyzing niche:', error);
      next(error);
    }
  };
}