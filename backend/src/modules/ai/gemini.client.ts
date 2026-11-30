import { logger } from '../../utils/logger.js';
import { GoogleGenAI } from '@google/genai';
import { generateImageWithFallback } from '../model-settings/model-settings.core.js';

export interface GeminiConfig {
  apiKey: string;
  model: string;
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  topK?: number;
}

export interface GenerateOptions {
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  topK?: number;
}

export interface GenerateResponse {
  text: string;
  usage?: {
    promptTokens: number;
    candidatesTokens: number;
    totalTokens: number;
  };
}

export interface ImageGenerationOptions {
  prompt: string;
  aspectRatio?: '1:1' | '3:4' | '4:3' | '9:16' | '16:9';
  imageSize?: string;
}

export interface ImageGenerationResponse {
  imageData: string;
  mimeType?: string;
}

export class GeminiClient {
  private genAI: GoogleGenAI;
  private configured: boolean;
  private model: string;
  private defaultConfig: {
    temperature: number;
    maxOutputTokens: number;
    topP: number;
    topK: number;
  };

  constructor(config: GeminiConfig) {
    // Kalit bo'lmasa ham obyekt quriladi — server ishga tushsin va UI ochilsin.
    // Xato faqat AI haqiqatan chaqirilganda beriladi, shunda kalitsiz ham
    // ilovani ochib ko'rish mumkin.
    this.configured = Boolean(config.apiKey);

    if (!this.configured) {
      logger.warn('GEMINI_API_KEY yo\'q — AI qadamlari ishlamaydi, qolgani ishlaydi');
    }

    this.genAI = new GoogleGenAI({
      apiKey: config.apiKey || 'not-configured',
    });

    this.model = config.model;
    this.defaultConfig = {
      temperature: config.temperature || 0.7,
      maxOutputTokens: config.maxOutputTokens || 8192,
      topP: config.topP || 0.95,
      topK: config.topK || 40,
    };

    if (this.configured) {
      logger.info(`Gemini client initialized with model: ${this.model}`);
    }
  }

  /** AI chaqirilishidan oldin kalit borligini tekshiradi */
  private ensureConfigured(): void {
    if (!this.configured) {
      throw new Error(
        'GEMINI_API_KEY sozlanmagan. backend/.env ichiga kalitingizni qo\'shing (aistudio.google.com).'
      );
    }
  }

  async generate(
    systemPrompt: string,
    userPrompt: string,
    options: GenerateOptions = {}
  ): Promise<GenerateResponse> {
    const startTime = Date.now();

    try {
      this.ensureConfigured();
      const config = { ...this.defaultConfig, ...options };
      const fullPrompt = `${systemPrompt}\n\n${userPrompt}`;

      const response = await this.genAI.models.generateContent({
        model: this.model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: fullPrompt,
              },
            ],
          },
        ],
        config: {
          temperature: config.temperature,
          topP: config.topP,
          topK: config.topK,
          maxOutputTokens: config.maxOutputTokens,
        },
      });

      const responseTime = Date.now() - startTime;

      if (!response.text) {
        throw new Error('No text in Gemini response');
      }

      logger.info('Gemini API call successful', {
        model: this.model,
        responseTime,
        tokens: response.usageMetadata?.totalTokenCount || 0,
      });

      return {
        text: response.text,
        usage: {
          promptTokens: response.usageMetadata?.promptTokenCount || 0,
          candidatesTokens: response.usageMetadata?.candidatesTokenCount || 0,
          totalTokens: response.usageMetadata?.totalTokenCount || 0,
        },
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;

      if (error instanceof Error) {
        logger.error('Gemini client error:', {
          error: error.message,
          stack: error.stack,
          model: this.model,
          responseTime,
        });
        throw error;
      }

      logger.error('Unknown Gemini client error:', {
        error,
        model: this.model,
        responseTime,
      });
      throw new Error('Unknown error occurred while calling Gemini API');
    }
  }

  async generateJSON<T>(
    systemPrompt: string,
    userPrompt: string,
    options: GenerateOptions = {}
  ): Promise<T & { _usage?: { promptTokens: number; candidatesTokens: number; totalTokens: number } }> {
    const response = await this.generate(systemPrompt, userPrompt, options);

    try {
      const json = JSON.parse(response.text);
      return {
        ...json,
        _usage: response.usage,
      };
    } catch (error) {
      logger.error('Failed to parse Gemini JSON response:', {
        text: response.text.substring(0, 500),
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      const jsonMatch = response.text.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        try {
          const json = JSON.parse(jsonMatch[1]);
          return {
            ...json,
            _usage: response.usage,
          };
        } catch (e) {
          // Ignore
        }
      }

      throw new Error('Failed to parse Gemini response as JSON');
    }
  }

  async generateImage(options: ImageGenerationOptions): Promise<ImageGenerationResponse> {
    const startTime = Date.now();

    try {
      this.ensureConfigured();
      // Aktiv model DB'dan o'qiladi; 404 bo'lsa fallback zanjiri avtomatik ishlaydi
      const result = await generateImageWithFallback(
        process.env.GEMINI_API_KEY || '',
        options.prompt,
      );

      logger.info('Image generated successfully', {
        model: result.model,
        responseTime: Date.now() - startTime,
        mimeType: result.mimeType,
        size: result.imageData.length,
      });

      return {
        imageData: result.imageData,
        mimeType: result.mimeType,
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;

      if (error instanceof Error) {
        logger.error('Image generation error:', {
          error: error.message,
          stack: error.stack,
          responseTime,
        });
        throw error;
      }

      logger.error('Unknown image generation error:', {
        error,
        responseTime,
      });
      throw new Error('Unknown error occurred while generating image');
    }
  }

  async generateMultipleImages(
    prompts: string[],
    _options: Omit<ImageGenerationOptions, 'prompt'> = {}
  ): Promise<ImageGenerationResponse[]> {
    const results: ImageGenerationResponse[] = [];

    for (let i = 0; i < prompts.length; i++) {
      logger.info(`Generating image ${i + 1}/${prompts.length}`);

      const result = await this.generateImage({
        prompt: prompts[i],
      });

      results.push(result);

      if (i < prompts.length - 1) {
        await this.sleep(1000);
      }
    }

    return results;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
