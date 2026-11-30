import {
  type Request,
  type Response,
  type NextFunction,
  type RequestHandler,
} from 'express';
import { ZodError } from 'zod';
import { VideoService, VideoInputError } from './video.service.js';
import { VideoGenerationSchema } from './video.types.js';
import { logger } from '../../utils/logger.js';

const videoService = new VideoService();

export class VideoController {
  /**
   * POST /video/generate
   */
  generateVideo: RequestHandler = async (
    req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const user = (req as any).user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const validatedData = VideoGenerationSchema.parse(req.body);

      const result = await videoService.generateVideo({
        title: validatedData.title,
        parts: validatedData.parts,
        resolution: validatedData.resolution,
        fps: validatedData.fps,
        transition: validatedData.transition,
        backgroundMusic: validatedData.backgroundMusic,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      // Foydalanuvchi ma'lumoti xatosi (bo'sh url, yetishmayotgan fayl) → 400
      if (error instanceof ZodError) {
        logger.warn('Video generation payload validation failed', {
          issues: error.issues?.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
        });
        res.status(400).json({
          success: false,
          message: 'Video so\u2019rovi to\u2019liq emas yoki formati xato.',
        });
        return;
      }

      if (error instanceof VideoInputError) {
        logger.warn('Video generation rejected', { message: error.message });
        res.status(400).json({ success: false, message: error.message });
        return;
      }

      logger.error('Error generating video:', error);
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : 'Failed to generate video',
      });
    }
  };

  /**
   * GET /video/list
   */
  listVideos: RequestHandler = async (
    _req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const videos = await videoService.listVideos();
      res.status(200).json({ success: true, data: videos });
    } catch (error) {
      logger.error('Error listing videos:', error);
      res.status(500).json({ success: false, message: 'Failed to list videos' });
    }
  };
}
