import {
  type Request,
  type Response,
  type NextFunction,
  type RequestHandler,
} from 'express';
import { AudioService } from './audio.service.js';
import { AudioGenerationSchema, DemoGenerationSchema } from './audio.types.js';
import { logger } from '../../utils/logger.js';

const audioService = new AudioService();

export class AudioController {
  getLanguages: RequestHandler = async (
    _req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const languages = audioService.getSupportedLanguages();
      res.status(200).json({ success: true, data: languages });
    } catch (error) {
      logger.error('Error getting languages:', error);
      res.status(500).json({ success: false, message: 'Failed to get languages' });
    }
  };

  listVoices: RequestHandler = async (
    req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const { language, locale, gender } = req.query;
      const voices = await audioService.listVoices({
        language: language as string,
        locale: locale as string,
        gender: gender as 'Male' | 'Female',
      });
      res.status(200).json({ success: true, data: voices });
    } catch (error) {
      logger.error('Error listing voices:', error);
      res.status(500).json({ success: false, message: 'Failed to list voices' });
    }
  };

  generateDemo: RequestHandler = async (
    req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const validatedData = DemoGenerationSchema.parse(req.body);
      const result = await audioService.generateDemo(
        validatedData.voice,
        validatedData.language || 'en',
        validatedData.text
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      logger.error('Error generating demo:', error);
      res.status(500).json({ success: false, message: 'Failed to generate demo audio' });
    }
  };

  generateVoiceover: RequestHandler = async (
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

      const validatedData = AudioGenerationSchema.parse(req.body);

      if (!validatedData.script?.structure) {
        res.status(400).json({ success: false, message: 'Script structure is required' });
        return;
      }

      const result = await audioService.generateVoiceoverFromScript({
        script: validatedData.script,
        voice: validatedData.voice,
        language: validatedData.language,
        rate: validatedData.rate,
        volume: validatedData.volume,
        pitch: validatedData.pitch,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      logger.error('Error generating voiceover:', error);
      res.status(500).json({ success: false, message: 'Failed to generate voiceover' });
    }
  };
}
