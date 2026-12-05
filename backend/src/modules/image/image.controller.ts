import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { hasTextAiKey } from '../ai/ai-keys.js';
import { ZodError } from 'zod';
import fs from 'fs/promises';
import path from 'path';
import { ImageService } from './image.service.js';
import { GeminiClient } from '../ai/gemini.client.js';
import { ImageGenerationSchema } from './image.types.js';
import { logger } from '../../utils/logger.js';

const IMAGES_DIR = path.join(process.cwd(), 'storage', 'images');
const VIDEOS_DIR = path.join(process.cwd(), 'storage', 'videos');

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
};

const geminiClient = new GeminiClient({
  apiKey: process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || '',
  model: process.env.IMAGE_MODEL || 'gemini-2.5-flash-image',
});

const imageService = new ImageService(geminiClient);

export class ImageController {
  /**
   * POST /image/generate — server-side generation (legacy, still works)
   */
  generateImages: RequestHandler = async (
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

      const validatedData = ImageGenerationSchema.parse(req.body);

      if (!validatedData.script) {
        res.status(400).json({ success: false, message: 'Script is required' });
        return;
      }
      if (!validatedData.research) {
        res.status(400).json({ success: false, message: 'Research data is required' });
        return;
      }
      if (!validatedData.analysis) {
        res.status(400).json({ success: false, message: 'Analysis data is required' });
        return;
      }

      // Matn (Groq — bepul), rasm (Pollinations — bepul). Gemini bo'lsa sifatliroq.
      if (!hasTextAiKey((req as any).user?.id ?? (req as any).user?.userId)) {
        logger.warn('AI kaliti yo\'q — bepul zaxira rejimida davom etiladi');
      }

      const result = await imageService.generateImages({
        script: validatedData.script,
        research: validatedData.research,
        analysis: validatedData.analysis,
        shotsPerPart: validatedData.shotsPerPart,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      logger.error('Error generating images:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof Error) {
        if (error.message.includes('API key')) {
          res.status(401).json({ success: false, message: 'Invalid API key. Please check your GEMINI_API_KEY.' });
          return;
        }
        if (error.message.includes('quota') || error.message.includes('429')) {
          res.status(429).json({ success: false, message: 'API quota exceeded. Please try again later.' });
          return;
        }
        if (error instanceof ZodError) {
          res.status(400).json({ success: false, message: 'Invalid request data.' });
          return;
        }
      }

      res.status(500).json({ success: false, message: 'Failed to generate images. Please try again later.' });
    }
  };

  /**
   * POST /image/prompts — returns shot prompts without generating images.
   * Frontend uses these prompts with client's own Google AI key.
   */
  generatePrompts: RequestHandler = async (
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

      const validatedData = ImageGenerationSchema.parse(req.body);

      if (!validatedData.script?.structure?.length) {
        res.status(400).json({ success: false, message: 'Script with structure is required' });
        return;
      }

      const result = await imageService.generatePrompts({
        script: validatedData.script,
        research: validatedData.research,
        analysis: validatedData.analysis,
        shotsPerPart: validatedData.shotsPerPart,
        secondsPerShot: validatedData.secondsPerShot,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      logger.error('Error generating prompts:', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      if (error instanceof ZodError) {
        res.status(400).json({ success: false, message: 'Invalid request data.' });
        return;
      }

      res.status(500).json({ success: false, message: 'Failed to generate prompts.' });
    }
  };

  /**
   * POST /image/upload — accepts client-generated images (base64) and saves to storage.
   * Body: { images: Array<{ partNumber, shotIndex, mimeType, data }> }
   */
  uploadImages: RequestHandler = async (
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

      const { images } = req.body;
      if (!Array.isArray(images) || images.length === 0) {
        res.status(400).json({ success: false, message: 'images array is required' });
        return;
      }

      if (images.length > 50) {
        res.status(400).json({ success: false, message: 'Maximum 50 images per request' });
        return;
      }

      await fs.mkdir(IMAGES_DIR, { recursive: true });

      const results: Array<{ partNumber: number; shotIndex: number; url: string }> = [];

      for (const img of images) {
        const { partNumber, shotIndex, mimeType, data } = img;
        if (!partNumber || shotIndex === undefined || !data) continue;

        const ext = MIME_EXTENSIONS[(mimeType || 'image/png').toLowerCase()] ?? 'png';
        const fileName = `part-${partNumber}-shot-${shotIndex + 1}-${Date.now()}.${ext}`;
        const filePath = path.join(IMAGES_DIR, fileName);

        const buffer = Buffer.from(data, 'base64');
        await fs.writeFile(filePath, buffer);

        results.push({
          partNumber,
          shotIndex,
          url: `/storage/images/${fileName}`,
        });
      }

      logger.info('Client images uploaded', { count: results.length });

      res.status(200).json({ success: true, data: { uploaded: results } });
    } catch (error) {
      logger.error('Error uploading images:', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ success: false, message: 'Failed to upload images.' });
    }
  };

  /**
   * POST /image/upload-video — accepts client-generated Veo video clips (base64).
   * Body: { videos: Array<{ partNumber, shotIndex, mimeType, data }> }
   */
  uploadVideos: RequestHandler = async (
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

      const { videos } = req.body;
      if (!Array.isArray(videos) || videos.length === 0) {
        res.status(400).json({ success: false, message: 'videos array is required' });
        return;
      }

      await fs.mkdir(VIDEOS_DIR, { recursive: true });

      const results: Array<{ partNumber: number; shotIndex: number; url: string }> = [];

      for (const vid of videos) {
        const { partNumber, shotIndex, data } = vid;
        if (!partNumber || shotIndex === undefined || !data) continue;

        const fileName = `veo-part-${partNumber}-shot-${shotIndex + 1}-${Date.now()}.mp4`;
        const filePath = path.join(VIDEOS_DIR, fileName);

        const buffer = Buffer.from(data, 'base64');
        await fs.writeFile(filePath, buffer);

        results.push({
          partNumber,
          shotIndex,
          url: `/storage/videos/${fileName}`,
        });
      }

      logger.info('Veo video clips uploaded', { count: results.length });

      res.status(200).json({ success: true, data: { uploaded: results } });
    } catch (error) {
      logger.error('Error uploading videos:', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ success: false, message: 'Failed to upload videos.' });
    }
  };
}
