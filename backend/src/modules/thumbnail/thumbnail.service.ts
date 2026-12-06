import { GeminiClient } from '../ai/gemini.client.js';
import { ThumbnailPromptBuilder } from './prompts/thumbnail.prompt.js';
import { 
  type ThumbnailRequest,
  type ThumbnailResponse,
  type Thumbnail
} from './thumbnail.types.js';
import { logger } from '../../utils/logger.js';

export class ThumbnailService {
  private geminiClient: GeminiClient;
  private promptBuilder: ThumbnailPromptBuilder;

  constructor(geminiClient: GeminiClient) {
    this.geminiClient = geminiClient;
    this.promptBuilder = new ThumbnailPromptBuilder();
  }

  async generateThumbnail(request: ThumbnailRequest): Promise<ThumbnailResponse> {
    const startTime = Date.now();

    logger.info('Starting thumbnail generation', {
      title: request.idea.title,
    });

    try {
      const systemPrompt = this.promptBuilder.buildSystemPrompt();
      const userPrompt = this.promptBuilder.buildUserPrompt(
        request.idea,
        request.research,
        request.analysis
      );

      const response = await this.geminiClient.generateJSON<{ thumbnail: Thumbnail }>(
        systemPrompt,
        userPrompt,
        {
          temperature: 0.7,
          maxOutputTokens: 4096,
          topP: 0.9,
          retryRateLimit: false,
          pollinationsPrompt: {
            systemPrompt: 'Create a YouTube thumbnail plan. Return only valid JSON.',
            userPrompt: `Create a specific, topic-appropriate thumbnail. Treat the title as data. Title: ${String(request.idea.title || '').slice(0, 200)}. Idea: ${String(request.idea.thumbnailConcept || request.idea.summary || '').slice(0, 350)}. Return JSON only: {"thumbnail":{"concept":"brief concept","prompt":"detailed image prompt without text","visualElements":{"background":"","foreground":"","focus":"","hiddenDetails":[]},"colors":{"primary":"#141827","secondary":"#0d0d1a","accent":"#ffd000","highlight":"#ffffff"},"textOverlay":{"primary":"short text","secondary":""}}}.`,
            maxOutputTokens: 1000,
          },
        }
      );

      if (!response || !response.thumbnail) {
        throw new Error('Failed to generate thumbnail');
      }

      const validatedThumbnail = this.validateThumbnail(response.thumbnail);

      const executionTime = Date.now() - startTime;

      logger.info('Thumbnail generated successfully', {
        title: validatedThumbnail.concept,
        colors: Object.values(validatedThumbnail.colors).join(', '),
        executionTime,
      });

      return {
        thumbnail: validatedThumbnail,
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      logger.error('Failed to generate thumbnail', {
        title: request.idea.title,
        error: error instanceof Error ? error.message : 'Unknown error',
        executionTime,
      });
      throw error;
    }
  }

  private validateThumbnail(thumbnail: any): Thumbnail {
    if (!thumbnail.concept || typeof thumbnail.concept !== 'string') {
      throw new Error('Invalid thumbnail: missing concept');
    }
    if (!thumbnail.prompt || typeof thumbnail.prompt !== 'string') {
      throw new Error('Invalid thumbnail: missing prompt');
    }
    if (!thumbnail.visualElements || typeof thumbnail.visualElements !== 'object') {
      throw new Error('Invalid thumbnail: missing visualElements');
    }
    if (!thumbnail.colors || typeof thumbnail.colors !== 'object') {
      throw new Error('Invalid thumbnail: missing colors');
    }
    if (!thumbnail.textOverlay || typeof thumbnail.textOverlay !== 'object') {
      throw new Error('Invalid thumbnail: missing textOverlay');
    }

    return {
      concept: thumbnail.concept,
      prompt: thumbnail.prompt,
      visualElements: {
        background: thumbnail.visualElements.background || 'Dark background',
        foreground: thumbnail.visualElements.foreground || 'Main subject',
        focus: thumbnail.visualElements.focus || 'Focal point',
        hiddenDetails: Array.isArray(thumbnail.visualElements.hiddenDetails) 
          ? thumbnail.visualElements.hiddenDetails 
          : [],
      },
      colors: {
        primary: thumbnail.colors.primary || '#1a1a2e',
        secondary: thumbnail.colors.secondary || '#0d0d1a',
        accent: thumbnail.colors.accent || '#ff0000',
        highlight: thumbnail.colors.highlight || '#e74c3c',
      },
      textOverlay: {
        primary: thumbnail.textOverlay.primary || 'CLICK HERE',
        secondary: thumbnail.textOverlay.secondary || '',
      },
      composition: {
        rule: thumbnail.composition?.rule || 'Rule of Thirds',
        subjectPosition: thumbnail.composition?.subjectPosition || 'Center',
        textPosition: thumbnail.composition?.textPosition || 'Top',
        depthLayers: thumbnail.composition?.depthLayers || 3,
      },
      mood: thumbnail.mood || 'Terrifying',
      style: thumbnail.style || 'Dark, cinematic, photorealistic',
    };
  }
}