import { logger } from '../../utils/logger.js';
import Groq from 'groq-sdk';

export interface GroqConfig {
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
}

export interface GenerateOptions {
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  responseFormat?: 'json_object' | 'text';
}

export interface GenerateResponse {
  text: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export class GroqClient {
  private client: Groq;
  private model: string;
  private defaultConfig: {
    temperature: number;
    maxTokens: number;
    topP: number;
  };

  constructor(config: GroqConfig) {
    if (!config.apiKey) {
      throw new Error('GROQ_API_KEY is required');
    }

    this.client = new Groq({
      apiKey: config.apiKey,
    });

    this.model = config.model;
    this.defaultConfig = {
      temperature: config.temperature || 0.7,
      maxTokens: config.maxTokens || 4096,
      topP: config.topP || 0.95,
    };

    logger.info(`Groq client initialized with model: ${this.model}`);
  }

  async generate(
    systemPrompt: string,
    userPrompt: string,
    options: GenerateOptions = {}
  ): Promise<GenerateResponse> {
    const startTime = Date.now();

    try {
      const config = { ...this.defaultConfig, ...options };

      const messages: Groq.Chat.ChatCompletionMessageParam[] = [
        {
          role: 'system',
          content: systemPrompt,
        },
        {
          role: 'user',
          content: userPrompt,
        },
      ];

      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: messages,
        temperature: config.temperature,
        max_tokens: config.maxTokens,
        top_p: config.topP,
        response_format: config.responseFormat === 'json_object' 
          ? { type: 'json_object' } 
          : undefined,
      });

      const responseTime = Date.now() - startTime;
      const text = response.choices[0]?.message?.content || '';

      const usage = response.usage ? {
        promptTokens: response.usage.prompt_tokens || 0,
        completionTokens: response.usage.completion_tokens || 0,
        totalTokens: response.usage.total_tokens || 0,
      } : undefined;

      logger.info('Groq API call successful', {
        model: this.model,
        responseTime,
        tokens: usage?.totalTokens || 0,
        promptTokens: usage?.promptTokens || 0,
        completionTokens: usage?.completionTokens || 0,
      });

      return {
        text,
        usage,
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;

      if (error instanceof Error) {
        logger.error('Groq client error:', {
          error: error.message,
          stack: error.stack,
          model: this.model,
          responseTime,
        });
        throw error;
      }

      logger.error('Unknown Groq client error:', {
        error,
        model: this.model,
        responseTime,
      });
      throw new Error('Unknown error occurred while calling Groq API');
    }
  }

  async generateJSON<T>(
    systemPrompt: string,
    userPrompt: string,
    options: GenerateOptions = {}
  ): Promise<T & { _usage?: { promptTokens: number; completionTokens: number; totalTokens: number } }> {
    const response = await this.generate(
      systemPrompt,
      userPrompt,
      {
        ...options,
        responseFormat: 'json_object',
      }
    );

    try {
      const json = JSON.parse(response.text);
      return {
        ...json,
        _usage: response.usage,
      };
    } catch (error) {
      logger.error('Failed to parse Groq JSON response:', {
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

      throw new Error('Failed to parse Groq response as JSON');
    }
  }
}