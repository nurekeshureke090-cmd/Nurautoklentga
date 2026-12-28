import { logger } from '../../utils/logger.js';

export class AIProviderTimeout extends Error {
  constructor() {
    super('AI xizmati vaqtida javob bermadi. So\'rov xizmatda bajarilgan va xarajat bo\'lgan bo\'lishi mumkin.');
    this.name = 'AIProviderTimeout';
  }
}

function isProviderTimeout(error: unknown): boolean {
  return error instanceof AIProviderTimeout || 
         (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError'));
}

export interface GenerateOptions {
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  topK?: number;
  retryRateLimit?: boolean;
  images?: Array<{ mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }>;
  timeoutMs?: number;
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

export interface RequestyConfig {
  apiKey: string;
  baseUrl?: string;
  models?: string[];
  defaultModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
}

async function requestyGenerate(
  systemPrompt: string,
  userPrompt: string,
  config: RequestyConfig,
  options: GenerateOptions = {},
): Promise<GenerateResponse> {
  const baseUrl = config.baseUrl || 'https://router.requesty.ai/v1';
  const apiKey = config.apiKey;
  
  if (!apiKey) {
    throw new Error('FREE_AI_KEY sozlanmagan.');
  }

  const modelsList = config.models && config.models.length > 0 
    ? config.models 
    : [config.defaultModel || 'openai/gpt-4o-mini'];

  let lastError = '';

  for (let i = 0; i < modelsList.length; i++) {
    const model = modelsList[i]!;
    
    try {
      logger.info(`Requesty model ${i + 1}/${modelsList.length}: "${model}"`);
      
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
          'ngrok-skip-browser-warning': '1',
        },
        signal: AbortSignal.timeout(options.timeoutMs ?? 90_000),
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: options.temperature ?? config.temperature ?? 0.7,
          max_tokens: options.maxOutputTokens ?? config.maxOutputTokens ?? 2048,
          top_p: options.topP ?? config.topP ?? 0.95,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        lastError = `Model "${model}" (${res.status}): ${body.slice(0, 120)}`;
        if (i < modelsList.length - 1) continue;
        throw new Error(lastError);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      
      const text = json.choices?.[0]?.message?.content ?? '';
      if (!text) {
        lastError = `Model "${model}" bo'sh javob`;
        if (i < modelsList.length - 1) continue;
        throw new Error(lastError);
      }

      logger.info(`Requesty OK: model="${model}", tokens=${json.usage?.total_tokens ?? 0}`);

      return {
        text,
        usage: {
          promptTokens: json.usage?.prompt_tokens ?? 0,
          candidatesTokens: json.usage?.completion_tokens ?? 0,
          totalTokens: json.usage?.total_tokens ?? 0,
        },
      };
      
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (i < modelsList.length - 1) continue;
      throw new Error(`AI ishlamadi: ${lastError}`);
    }
  }

  throw new Error(`Requesty.ai barcha modellarda ishlamadi: ${lastError}`);
}

export class GeminiClient {
  private config: RequestyConfig;

  constructor(config: { apiKey: string; model?: string; temperature?: number; maxOutputTokens?: number; topP?: number }) {
    const requestyKey = (process.env.FREE_AI_KEY ?? '').trim();
    const requestyUrl = (process.env.FREE_AI_URL ?? '').trim();
    const modelsEnv = (process.env.FREE_AI_MODELS ?? '').trim();
    const singleModel = (process.env.FREE_AI_MODEL ?? '').trim();
    
    const isGateway = requestyUrl.length > 0 && requestyUrl !== 'requesty';
    const modelsList = modelsEnv
      ? modelsEnv.split(',').map((m: string) => m.trim()).filter((m: string) => m.length > 0)
      : singleModel
        ? [singleModel]
        : [isGateway ? 'auto' : 'openai/gpt-4o-mini'];
    if (isGateway && !modelsList.includes('auto')) modelsList.push('auto');

    const base = (requestyUrl === 'requesty' || !requestyUrl ? 'https://router.requesty.ai/v1' : requestyUrl).replace(/\/$/, '');
    this.config = {
      apiKey: requestyKey,
      baseUrl: base.endsWith('/v1') ? base : `${base}/v1`,
      models: modelsList,
      defaultModel: config.model || modelsList[0],
      temperature: config.temperature || 0.7,
      maxOutputTokens: config.maxOutputTokens || 2048,
      topP: config.topP || 0.95,
    };

    if (!this.config.apiKey) {
      throw new Error('FREE_AI_KEY sozlanmagan.');
    }

    logger.info('Requesty.ai client initialized', { models: this.config.models });
  }

  async generate(
    systemPrompt: string,
    userPrompt: string,
    options: GenerateOptions = {}
  ): Promise<GenerateResponse> {
    return requestyGenerate(systemPrompt, userPrompt, this.config, options);
  }

  async generateJSON<T>(
    systemPrompt: string,
    userPrompt: string,
    options: GenerateOptions = {}
  ): Promise<T & { _usage?: { promptTokens: number; candidatesTokens: number; totalTokens: number } }> {
    const response = await this.generate(systemPrompt, userPrompt, options);
    return this.parseJSON<T>(response);
  }

  parseJSON<T>(response: GenerateResponse): T & { _usage?: { promptTokens: number; candidatesTokens: number; totalTokens: number } } {
    const clean = (s: string) => s.replace(/,\s*([}\]])/g, '$1').trim();

    try {
      return { ...JSON.parse(clean(response.text)), _usage: response.usage };
    } catch {}

    const fenced = response.text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenced) {
      try {
        return { ...JSON.parse(clean(fenced[1])), _usage: response.usage };
      } catch {}
    }

    const start = response.text.indexOf('{');
    const end = response.text.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return { ...JSON.parse(clean(response.text.slice(start, end + 1))), _usage: response.usage };
      } catch {}
    }

    throw new Error('Requesty.ai javobini JSON sifatida parse qilib bo\'lmadi');
  }

  async generateImage(_options: ImageGenerationOptions): Promise<ImageGenerationResponse> {
    throw new Error('Rasm generatsiyasi hozircha ishlamaydi.');
  }
}
