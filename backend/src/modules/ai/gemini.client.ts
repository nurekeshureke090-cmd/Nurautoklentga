import { logger } from '../../utils/logger.js';

// AIProviderTimeout - bu to'lov qilingan so'rovlar uchun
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

/**
 * REQUESTY.AI - yagona AI provider
 * 
 * FREE_AI_URL=requesty
 * FREE_AI_KEY=rqa_...
 * FREE_AI_MODELS=model1,model2,model3  (vergul bilan, avtomatik fallback)
 */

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
  models?: string[];  // Ko'p modellar bilan fallback
  defaultModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
}

/**
 * Ko'p modellar bilan ishlash - avtomatik fallback
 */
async function requestyGenerate(
  systemPrompt: string,
  userPrompt: string,
  config: RequestyConfig,
  options: GenerateOptions = {},
): Promise<GenerateResponse> {
  const baseUrl = config.baseUrl || 'https://router.requesty.ai/v1';
  const apiKey = config.apiKey;
  
  if (!apiKey) {
    throw new Error('FREE_AI_KEY (Requesty API key) sozlanmagan. Vercel Environment Variables → FREE_AI_KEY=rqa_...');
  }

  // Ko'p modellar ro'yxati
  const modelsList = config.models && config.models.length > 0 
    ? config.models 
    : [config.defaultModel || 'openai/gpt-4o-mini'];

  let lastError = '';

  // Har bir modelni ketma-ket sinab ko'ramiz
  for (let i = 0; i < modelsList.length; i++) {
    const model = modelsList[i]!;
    
    try {
      logger.info(`Requesty model ${i + 1}/${modelsList.length}: "${model}" sinab ko'rilmoqda...`);
      
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: options.temperature ?? config.temperature ?? 0.7,
          max_tokens: options.maxOutputTokens ?? config.maxOutputTokens ?? 8192,
          top_p: options.topP ?? config.topP ?? 0.95,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        lastError = `Model "${model}" (${res.status}): ${body.slice(0, 160)}`;
        
        // 4xx xatolar (model yo'q, kalit yaroqsiz, kredit yetmaydi)
        if (res.status >= 400 && res.status < 500) {
          logger.warn(`Requesty model "${model}" ishlamadi (${res.status}) — keyingisi sinaladi`, { error: lastError });
          if (i < modelsList.length - 1) continue;
        }
        
        // 5xx server xatolari
        if (res.status >= 500) {
          logger.warn(`Requesty model "${model}" server xatosi (${res.status}) — keyingisi sinaladi`);
          if (i < modelsList.length - 1) continue;
        }
        
        throw new Error(lastError);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      
      const text = json.choices?.[0]?.message?.content ?? '';
      const finishReason = json.choices?.[0]?.finish_reason ?? '';
      
      if (!text) {
        lastError = `Model "${model}" bo'sh javob qaytardi`;
        logger.warn(lastError);
        if (i < modelsList.length - 1) continue;
        throw new Error(lastError);
      }

      // Javob to'liq emas - max_tokens limitiga yetgan, keyingi modelni sinash
      if (finishReason === 'length') {
        lastError = `Model "${model}" javobni o'rtada to'xtatdi (token limit: ${json.usage?.completion_tokens ?? '?'})`;
        logger.warn(`Requesty model "${model}" finish_reason=length — to'liqroq javob uchun keyingisi sinaladi`);
        if (i < modelsList.length - 1) continue;
        // Oxirgi model bo'lsa ham, to'liqsiz javobni qaytaramiz (parse qilishga urinish)
        logger.warn('Oxirgi model ham length finish_reason qaytardi — to\'liqsiz javobni qaytaramiz');
      }

      logger.info(`Requesty muvaffaqiyatli: model="${model}", attempt=${i + 1}/${modelsList.length}, tokens=${json.usage?.total_tokens ?? 0}`);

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
      
      const isTimeout = isProviderTimeout(err) || 
        lastError.includes('AbortError') || 
        lastError.includes('TimeoutError') ||
        lastError.includes('timed out') ||
        lastError.includes('timeout');

      // Timeout yoki boshqa xato - keyingi modelni sinab ko'ramiz
      if (i < modelsList.length - 1) {
        if (isTimeout) {
          logger.warn(`Requesty model "${model}" timeout (${Math.round((options.timeoutMs ?? 120_000)/1000)}s) — keyingisi sinaladi`);
        } else {
          logger.warn(`Requesty model "${model}" xato berdi — keyingisi sinaladi`, { error: lastError });
        }
        continue;
      }
      
      // Oxirgi model ham ishlamadi
      if (isTimeout) {
        throw new Error(`Barcha ${modelsList.length} ta model timeout berdi. Internet ulanishini yoki Requesty.ai holatini tekshiring.`);
      }
      if (lastError.includes("ulanib bo'lmadi") || lastError.includes('fetch failed')) {
        throw new Error(`Requesty.ai'ga ulanib bo'lmadi (${lastError}). Internet/firewall yoki FREE_AI_KEY ni tekshiring.`);
      }
      throw new Error(`Requesty.ai ishlamadi: ${lastError}`);
    }
  }

  throw new Error(`Requesty.ai barcha ${modelsList.length} ta model bilan ishlamadi: ${lastError}`);
}

export class GeminiClient {
  private config: RequestyConfig;

  constructor(config: { apiKey: string; model?: string; temperature?: number; maxOutputTokens?: number; topP?: number }) {
    // Environment variables'dan Requesty konfiguratsiyasini o'qish
    const requestyKey = (process.env.FREE_AI_KEY ?? '').trim();
    const requestyUrl = (process.env.FREE_AI_URL ?? '').trim();
    const modelsEnv = (process.env.FREE_AI_MODELS ?? '').trim();
    const singleModel = (process.env.FREE_AI_MODEL ?? '').trim();
    
    // Ko'p modellar ro'yxati (vergul bilan)
    const modelsList = modelsEnv
      ? modelsEnv.split(',').map((m: string) => m.trim()).filter((m: string) => m.length > 0)
      : singleModel
        ? [singleModel]
        : ['openai/gpt-4o-mini'];

    this.config = {
      apiKey: requestyKey,
      baseUrl: requestyUrl === 'requesty' ? 'https://router.requesty.ai/v1' : requestyUrl || 'https://router.requesty.ai/v1',
      models: modelsList,
      defaultModel: config.model || modelsList[0],
      temperature: config.temperature || 0.7,
      maxOutputTokens: config.maxOutputTokens || 8192,
      topP: config.topP || 0.95,
    };

    if (!this.config.apiKey) {
      logger.error('FREE_AI_KEY (Requesty API key) sozlanmagan!');
      throw new Error(
        'FREE_AI_KEY sozlanmagan. Vercel Environment Variables → FREE_AI_KEY=rqa_... (requesty.ai hisobingizdan)'
      );
    }

    logger.info(`Requesty.ai client initialized`, {
      models: this.config.models,
      baseUrl: this.config.baseUrl,
    });
  }

  async generate(
    systemPrompt: string,
    userPrompt: string,
    options: GenerateOptions = {}
  ): Promise<GenerateResponse> {
    const startTime = Date.now();

    try {
      const response = await requestyGenerate(systemPrompt, userPrompt, this.config, options);
      const responseTime = Date.now() - startTime;

      logger.info('Requesty.ai API call successful', {
        responseTime,
        tokens: response.usage?.totalTokens || 0,
      });

      return response;
      
    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      if (isProviderTimeout(error)) throw new AIProviderTimeout();

      if (error instanceof Error) {
        logger.error('Requesty.ai client error:', {
          error: error.message,
          stack: error.stack,
          responseTime,
        });
        throw error;
      }

      logger.error('Unknown Requesty.ai error:', { error, responseTime });
      throw new Error('Requesty.ai chaqirishda noma\'lum xato yuz berdi');
    }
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
    try {
      const json = JSON.parse(response.text);
      return {
        ...json,
        _usage: response.usage,
      };
    } catch (error) {
      logger.error('Failed to parse Requesty JSON response:', {
        text: response.text.substring(0, 500),
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      // Bepul modellar JSON'ni har xil o'raydi - markdown, gap ichida, va h.k.
      // 1) ```json ... ``` yoki ``` ... ```
      const fenced = response.text.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (fenced) {
        try {
          const parsed = JSON.parse(fenced[1].trim());
          return { ...(parsed as T), _usage: response.usage };
        } catch {}
      }

      // 2) Matn ichidagi birinchi to'liq {...}
      const start = response.text.indexOf('{');
      if (start !== -1) {
        let depth = 0;
        let inString = false;
        let escaped = false;

        for (let i = start; i < response.text.length; i += 1) {
          const ch = response.text[i];
          if (inString) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === '"') inString = false;
            continue;
          }
          if (ch === '"') inString = true;
          else if (ch === '{') depth += 1;
          else if (ch === '}') {
            depth -= 1;
            if (depth === 0) {
              try {
                const embedded = response.text.slice(start, i + 1);
                const parsed = JSON.parse(embedded);
                return { ...(parsed as T), _usage: response.usage };
              } catch {}
            }
          }
        }
      }

      throw new Error('Requesty.ai javobini JSON sifatida parse qilib bo\'lmadi');
    }
  }

  async generateImage(options: ImageGenerationOptions): Promise<ImageGenerationResponse> {
    // Rasm generatsiyasi hozircha Requesty orqali qollab-quvvatlanmaydi
    // Keyinchalik flux yoki stable-diffusion modellarini qoshish mumkin
    throw new Error('Rasm generatsiyasi hozircha ishlamaydi. Faqat matn generatsiyasi qollab-quvvatlanadi.');
  }
}
