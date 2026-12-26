import { logger } from '../../utils/logger.js';
import { GoogleGenAI } from '@google/genai';
import { generateImageFree, generateImageWithFallback } from '../model-settings/model-settings.core.js';

/**
 * Matn (LLM) uchun bepul zaxira: Groq.
 *
 * Gemini kaliti yo'q bo'lsa yoki kvota/limit tugasa (429), matn vazifalari
 * Groq'ning bepul modeli bilan bajariladi. Rasm generatsiyasi faqat Gemini'da
 * qoladi (Groq rasm chizmaydi) вЂ” u holda tushunarli xato qaytariladi.
 *
 * Kalit: console.groq.com/keys в†’ GROQ_API_KEY (yoki Sozlamalar в†’ Groq).
 */
// A timed-out paid request may still complete remotely. Never silently resend it.
export class AIProviderTimeout extends Error {
  constructor() { super('AI xizmati vaqtida javob bermadi. SoвЂrov xizmatda bajarilgan va xarajat boвЂlgan boвЂlishi mumkin; qayta urinishdan oldin hisob tarixini tekshiring.'); this.name = 'AIProviderTimeout'; }
}
function isProviderTimeout(error: unknown): boolean {
  return error instanceof AIProviderTimeout || (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError'));
}

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_DEFAULT_MODEL = 'llama-3.3-70b-versatile';

function groqKey(): string {
  return (process.env.GROQ_API_KEY ?? '').trim();
}

function groqModel(): string {
  return (process.env.GROQ_MODEL ?? '').trim() || GROQ_DEFAULT_MODEL;
}

/** Gemini kaliti yo'q / kvota tugagan bo'lsa Groq'ga tushish kerakmi? */
function shouldFallbackToGroq(error: unknown): boolean {
  if (!groqKey()) return false;
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('gemini_api_key') ||
    msg.includes('api key') ||
    msg.includes('api_key') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('429') ||
    msg.includes('permission denied') ||
    msg.includes('unauthenticated') ||
    msg.includes('not configured')
  );
}

async function groqGenerate(
  systemPrompt: string,
  userPrompt: string,
  options: { temperature?: number; maxOutputTokens?: number; topP?: number; timeoutMs?: number } = {},
): Promise<GenerateResponse> {
  const configured = groqModel();
  // Model o'chirilgan/boshqa nom bo'lsa avtomatik zaxira modellarga o'tamiz.
  const models = [...new Set([configured, GROQ_DEFAULT_MODEL, 'llama-3.1-8b-instant'])];
  let lastError = '';
  const deadline = options.timeoutMs ? Date.now() + options.timeoutMs : undefined;

  for (const model of models) {
    try {
      const remaining = deadline === undefined ? undefined : deadline - Date.now();
      if (remaining !== undefined && remaining <= 0) throw new AIProviderTimeout();
      const res = await fetch(GROQ_ENDPOINT, {
        method: 'POST',
        ...(remaining !== undefined ? { signal: AbortSignal.timeout(remaining) } : {}),
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${groqKey()}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: options.temperature ?? 0.7,
          top_p: options.topP ?? 0.95,
          max_tokens: options.maxOutputTokens ?? 4096,
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        lastError = `Groq API ${res.status}: ${text.slice(0, 200)}`;
        // model yo'q / ruxsat yo'q в†’ keyingi modelni sinab ko'ramiz
        if (res.status === 400 || res.status === 404 || res.status === 401 || res.status === 403) {
          logger.warn(`Groq model "${model}" ishlamadi (${res.status}) вЂ” keyingisi sinaladi`);
          continue;
        }
        throw new Error(lastError);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };

      const text = json.choices?.[0]?.message?.content ?? '';
      if (!text) {
        lastError = 'Groq bo\'sh javob qaytardi';
        continue;
      }

      logger.info('Groq API call successful (fallback)', {
        model,
        tokens: json.usage?.total_tokens ?? 0,
      });

      return {
        text,
        usage: {
          promptTokens: json.usage?.prompt_tokens ?? 0,
          candidatesTokens: json.usage?.completion_tokens ?? 0,
          totalTokens: json.usage?.total_tokens ?? 0,
        },
      };
    } catch (err) {
      if (isProviderTimeout(err)) throw new AIProviderTimeout();
      lastError = err instanceof Error ? err.message : String(err);
      if (lastError.includes("Groq'ga ulanib bo'lmadi") || lastError.includes('fetch failed')) {
        throw new Error(
          `Groq'ga ulanib bo'lmadi (${lastError}). Internet/chegara yoki GROQ_API_KEY ni tekshiring.`,
        );
      }
    }
  }

  throw new Error(`Groq ishlamadi: ${lastError}`);
}

/**
 * KALITLAR HOVUZI (key pool) вЂ” bir nechta bepul kalitni navbat bilan ishlatadi.
 *
 * Nega kerak: har bepul kalitning kunlik kvotasi bor. 5 ta bepul Google hisobidan
 * olingan kalit = ~5x kunlik limit. Bu "yangi kalit yaratadigan" sehrli vosita EMAS вЂ”
 * shunchaki bir nechta HAQIQIY kalitni navbat bilan ishlatish (round-robin).
 *
 * Kalitlar `GEMINI_API_KEYS` ga vergul bilan yoziladi:
 *   GEMINI_API_KEYS=AIza...,AIza...,AIza...
 * Yoki bitta qatorda Sozlamalar в†’ Ulanishlar в†’ Gemini maydoniga vergul bilan.
 *
 * MUHIM: kalitlarni avtomatik generatsiya qiluvchi GitHub loyihalari (kvota aylanib
 * o'tadigan "key rotator", "leech" skriptlari) вЂ” bu Google shartlarini buzadi,
 * hisob bloklanadi va foyda bermaydi. Bu yerda faqat O'ZINGIZ yaratgan kalitlar.
 */
const keyPool: string[] = [];
let keyCursor = 0;

/** Hovuzni yangilash (env + foydalanuvchi kalitidan) */
export function refreshKeyPool(userKey?: string | null): string[] {
  const raw = [process.env.GEMINI_API_KEYS ?? '', process.env.GEMINI_API_KEY ?? '', userKey ?? '']
    .join(',')
    .split(/[,\s]+/)
    .map((k) => k.trim())
    .filter((k) => k.length > 10);

  const unique = [...new Set(raw)];
  keyPool.length = 0;
  keyPool.push(...unique);
  return unique;
}

/** Navbatdagi kalit (round-robin) вЂ” kvota tugagan kalit keyingisiga o'tadi */
function nextKey(): string | null {
  if (keyPool.length === 0) refreshKeyPool();
  if (keyPool.length === 0) return null;
  const key = keyPool[keyCursor % keyPool.length]!;
  keyCursor = (keyCursor + 1) % keyPool.length;
  return key;
}

/** Hovuzdagi kalitlar soni (diagnostika uchun) */
export function keyPoolSize(): number {
  if (keyPool.length === 0) refreshKeyPool();
  return keyPool.length;
}

/**
 * Bepul matn/rasm zaxirasi вЂ” ko'p provayderli OPENAI-mos API.
 *
 * Bitta `FREE_AI_URL` + `FREE_AI_KEY` bilan istalgan OpenAI-mos bepul xizmat
 * ishlaydi: OpenRouter (`https://openrouter.ai/api/v1`), Groq, Cerebras,
 * Mistral, Together, GitHub Models va h.k.
 */
async function freeOpenAiChat(
  systemPrompt: string,
  userPrompt: string,
  options: { temperature?: number; maxOutputTokens?: number; topP?: number; timeoutMs?: number } = {},
): Promise<GenerateResponse | null> {
  const resolved = resolveFreeAi(
    process.env.FREE_AI_URL,
    process.env.FREE_AI_MODEL,
    process.env.CLOUDFLARE_ACCOUNT_ID,
  );
  const base = resolved.url;
  const key = (process.env.FREE_AI_KEY ?? '').trim();
  // Groq preseti uchun alohida GROQ_API_KEY ham yetarli
  const effectiveKey = key || (resolved.preset === 'groq' ? groqKey() : '');
  if (!base || !effectiveKey) return null;

  // Ko'p modellar ro'yxati (vergul bilan: FREE_AI_MODELS=model1,model2,model3)
  const modelsEnv = (process.env.FREE_AI_MODELS ?? '').trim();
  const modelsList = modelsEnv
    ? modelsEnv.split(',').map((m: string) => m.trim()).filter((m: string) => m.length > 0)
    : [resolved.model || 'meta-llama/llama-3.3-70b-instruct:free'];

  let lastError = '';

  // Har bir modelni ketma-ket sinab ko'ramiz
  for (let i = 0; i < modelsList.length; i++) {
    const model = modelsList[i]!;
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${effectiveKey}` },
        signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
        body: JSON.stringify({
          model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxOutputTokens ?? 4096,
      }),
    });
  } catch (err) {
    if (isProviderTimeout(err)) throw new AIProviderTimeout();
    throw new Error(
      `Bepul AI manziliga ulanib bo'lmadi (${err instanceof Error ? err.message : String(err)})`,
    );
  }

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        lastError = `Model "${model}" (${res.status}): ${body.slice(0, 120)}`;
        if (i < modelsList.length - 1) {
          logger.warn(`FREE_AI model "${model}" ishlamadi (${res.status}) — keyingisi sinaladi`);
          continue;
        }
        throw new Error(lastError);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      const text = json.choices?.[0]?.message?.content ?? '';
      if (!text) {
        lastError = `Model "${model}" bo'sh javob qaytardi`;
        if (i < modelsList.length - 1) {
          logger.warn(`FREE_AI model "${model}" bo'sh javob — keyingisi sinaladi`);
          continue;
        }
        throw new Error(lastError);
      }

      logger.info('Bepul AI (OpenAI-mos) ishlatildi', {
        model,
        preset: resolved.preset ?? 'custom',
        tokens: json.usage?.total_tokens ?? 0,
        attemptNumber: i + 1,
        totalModels: modelsList.length,
      });

      return {
        text,
        usage: {
          promptTokens: json.usage?.prompt_tokens ?? 0,
          candidatesTokens: json.usage?.completion_tokens ?? 0,
          totalTokens: json.usage?.total_tokens ?? 0,
        },
      };
    } catch (err) {
      if (isProviderTimeout(err)) throw new AIProviderTimeout();
      lastError = err instanceof Error ? err.message : String(err);
      
      if (i === modelsList.length - 1) {
        if (lastError.includes("ulanib bo'lmadi") || lastError.includes('fetch failed')) {
          throw new Error(
            `Bepul AI'ga ulanib bo'lmadi (${lastError}). Internet/chegara yoki FREE_AI_KEY ni tekshiring.`,
          );
        }
        throw new Error(`Bepul AI ishlamadi: ${lastError}`);
      }
      
      logger.warn(`FREE_AI model "${model}" xato berdi — keyingisi sinaladi`, { error: lastError });
    }
  }

  throw new Error(`Bepul AI ishlamadi (${modelsList.length} ta model sinovdan o'tmadi): ${lastError}`);
}

/**
 * TAYYOR PRESETLAR вЂ” `FREE_AI_URL` ga qisqa nom yozsangiz avtomatik to'ldiriladi.
 *
 * Meta AI (meta.ai) вЂ” bu chat ilovasi, ochiq API'si YO'Q. Lekin Meta'ning Llama
 * modellari ochiq va ularni quyidagi xizmatlar BEPUL beradi (karta talab qilinmaydi):
 *   groq        в†’ Llama 3.3 70B, kuniga ~14 400 so'rov (eng saxiy bepul limit)
 *   openrouter  в†’ 20+ bepul model (`:free`), kuniga ~50-1000 so'rov
 *   nim         в†’ NVIDIA NIM, 27 ta Llama modeli, karta kerak emas
 *   cloudflare  в†’ Workers AI, kuniga 10 000 "neuron" bepul
 *   huggingface в†’ 100k+ ochiq model, soatiga ~60 so'rov
 *   cerebras    в†’ juda tez, lekin karta talab qiladi
 */
const FREE_AI_PRESETS: Record<
  string,
  { url: string; model: string; note: string }
> = {
  requesty: {
    url: 'https://router.requesty.ai/v1',
    model: 'openai/gpt-4o-mini',
    note: 'Ko''p provayderli gateway, avtomatik failover',
  },
  groq: {
    url: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    note: 'Llama 3.3 70B, ~14 400 soвЂrov/kun',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    note: '20+ bepul model, kuniga ~50 soвЂrov',
  },
  nim: {
    url: 'https://integrate.api.nvidia.com/v1',
    model: 'meta/llama-3.3-70b-instruct',
    note: 'NVIDIA NIM, 27 ta Llama modeli',
  },
  cloudflare: {
    url: 'https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/v1',
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    note: 'Workers AI, kuniga 10 000 neuron',
  },
  huggingface: {
    url: 'https://router.huggingface.co/v1',
    model: 'meta-llama/Llama-3.3-70B-Instruct',
    note: 'HF Router, soatiga ~60 soвЂrov',
  },
  cerebras: {
    url: 'https://api.cerebras.ai/v1',
    model: 'llama-3.3-70b',
    note: 'Eng tez, karta talab qiladi',
  },
};

/** `FREE_AI_URL` preset nomi bo'lsa вЂ” haqiqiy manzil va modelni qaytaradi */
export function resolveFreeAi(
  urlEnv?: string,
  modelEnv?: string,
  accountId?: string,
): { url: string; model: string; preset: string | null } {
  const rawUrl = (urlEnv ?? '').trim().replace(/\/$/, '');
  const rawModel = (modelEnv ?? '').trim();
  const presetKey = rawUrl.toLowerCase();

  const preset = FREE_AI_PRESETS[presetKey];
  if (preset) {
    const url = preset.url.replace('{ACCOUNT_ID}', (accountId ?? '').trim());
    return { url, model: rawModel || preset.model, preset: presetKey };
  }
  return { url: rawUrl, model: rawModel, preset: null };
}

/** Presetlar ro'yxati (UI/diagnostika uchun) */
export function freeAiPresets(): Array<{ key: string; model: string; note: string }> {
  return Object.entries(FREE_AI_PRESETS).map(([key, v]) => ({
    key,
    model: v.model,
    note: v.note,
  }));
}

/**
 * Uchinchi (oxirgi) zaxira: Pollinations matn API.
 * Yangi Gateway API uchun POLLINATIONS_API_KEY ishlatiladi; kalit bo'lmasa
 * Classic endpoint eski o'rnatishlar bilan moslik uchun saqlanadi.
 */
export async function pollinationsText(
  systemPrompt: string,
  userPrompt: string,
  options: { temperature?: number; maxOutputTokens?: number; retryRateLimit?: boolean; plainText?: boolean; timeoutMs?: number } = {},
): Promise<GenerateResponse> {
  if (process.env.FREE_TEXT_FALLBACK === 'false') {
    throw new Error("Bepul matn zaxirasi o'chirilgan (FREE_TEXT_FALLBACK=false)");
  }

  const apiKey = (process.env.POLLINATIONS_API_KEY ?? '').trim();
  const useGateway = Boolean(apiKey);
  const endpoint = useGateway
    ? 'https://gen.pollinations.ai/v1/chat/completions'
    : options.plainText
      ? 'https://text.pollinations.ai/'
      : 'https://text.pollinations.ai/openai';
  const requestBody = {
    model: useGateway
      ? ((process.env.POLLINATIONS_MODEL ?? '').trim() || 'openai/gpt-5.4-nano')
      : ((process.env.FREE_TEXT_MODEL ?? '').trim() || 'openai-fast'),
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxOutputTokens ?? 4096,
    ...(useGateway ? {} : { referrer: 'nurauto' }),
  };
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (useGateway) headers.authorization = `Bearer ${apiKey}`;

  const send = async (timeoutMs: number): Promise<Response> => {
    try {
      return await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify(requestBody),
      });
    } catch (err) {
      throw new Error(
        `Pollinations'ga ulanib bo'lmadi (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  };

  let res = await send(options.timeoutMs ?? (options.retryRateLimit === false ? 25_000 : 120_000));

  // Classic public endpoint may ask callers to wait after a shared-IP rate limit.
  // Gateway API errors are returned immediately so an invalid key/balance is visible.
  if (!useGateway && options.retryRateLimit !== false && (res.status === 402 || res.status === 429 || res.status === 503)) {
    const body = await res.clone().text().catch(() => '');
    const m = /retry\s+after\s+(\d+)\s*s/i.exec(body);
    const wait = Math.min(m ? Number(m[1]) : 45, 90) * 1000;
    logger.info('Pollinations Classic limiti вЂ” kutilmoqda', { soniya: Math.round(wait / 1000) });
    await new Promise((resolve) => setTimeout(resolve, wait + 1500));
    res = await send(120_000);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const detail = body.replace(/\s+/g, ' ').slice(0, 240);
    if (useGateway && (res.status === 401 || res.status === 403)) {
      throw new Error(`Pollinations API kaliti yaroqsiz yoki ruxsati yo'q (${res.status}). Vercel Environment Variables ichida POLLINATIONS_API_KEY ni tekshiring.`);
    }
    if (useGateway && res.status === 402) {
      throw new Error('Pollinations API balans/budget yetarli emas (402). Pollinations hisobidagi limitni tekshiring.');
    }
    throw new Error(`Pollinations API ${res.status}: ${detail || res.statusText}`);
  }

  const raw = (await res.text()).trim();
  if (!raw) throw new Error('Pollinations bo\'sh javob qaytardi');

  try {
    const json = JSON.parse(raw) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (text) {
      logger.info('Pollinations matn ishlatildi', {
        mode: useGateway ? 'gateway' : 'classic',
        model: requestBody.model,
        tokens: json.usage?.total_tokens ?? 0,
      });
      return {
        text,
        provider: 'pollinations',
        usage: {
          promptTokens: json.usage?.prompt_tokens ?? 0,
          candidatesTokens: json.usage?.completion_tokens ?? 0,
          totalTokens: json.usage?.total_tokens ?? 0,
        },
      };
    }
  } catch {
    // Classic endpoint ba'zan sof matn qaytaradi.
  }

  if (useGateway) {
    throw new Error('Pollinations Gateway OpenAI formatida javob qaytarmadi (choices[0].message.content topilmadi).');
  }
  logger.info('Pollinations Classic sof matn javobi ishlatildi');
  return { text: raw, provider: 'pollinations' };
}

/** Qaysi provayder ishlatilmoqda (UI/diagnostika uchun) */
export function aiProviders(): {
  gemini: boolean;
  geminiKeys: number;
  groq: boolean;
  groqModel: string;
  freeAiUrl: boolean;
  freeAiPreset: string | null;
} {
  return {
    gemini: Boolean((process.env.GEMINI_API_KEY ?? '').trim()),
    geminiKeys: keyPoolSize(),
    groq: Boolean(groqKey()),
    groqModel: groqModel(),
    freeAiUrl: Boolean((process.env.FREE_AI_URL ?? '').trim()),
    freeAiPreset: resolveFreeAi(process.env.FREE_AI_URL, process.env.FREE_AI_MODEL, process.env.CLOUDFLARE_ACCOUNT_ID).preset,
  };
}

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
  retryRateLimit?: boolean;
  /** Optional image inputs for Gemini multimodal analysis. Text-only fallbacks do not receive them. */
  images?: Array<{ mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }>;
  allowPollinations?: boolean;
  pollinationsPrompt?: { systemPrompt: string; userPrompt: string; maxOutputTokens?: number; plainText?: boolean };
}

export interface GenerateResponse {
  text: string;
  provider?: 'pollinations';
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

/** JSON matnini xavfsiz o'qish вЂ” xato bo'lsa `null` (zanjirda keyingi usul sinaladi). */
function tryParseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text.trim());
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Matn ichidan birinchi to'liq `{вЂ¦}` blokini ajratib oladi (qavslar balansi bo'yicha).
 * Bepul modellar ko'pincha javobni gap bilan o'raydi: "Mana tahlil: { вЂ¦ }".
 * Satr ichidagi qavslar (`"вЂ¦{вЂ¦}вЂ¦"`) hisobga olinmaydi.
 */
function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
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
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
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
    // Kalit bo'lmasa ham obyekt quriladi вЂ” server ishga tushsin va UI ochilsin.
    // Xato faqat AI haqiqatan chaqirilganda beriladi, shunda kalitsiz ham
    // ilovani ochib ko'rish mumkin.
    this.configured = Boolean(config.apiKey);

    if (!this.configured) {
      logger.warn('GEMINI_API_KEY yo\'q вЂ” AI qadamlari ishlamaydi, qolgani ishlaydi');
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
        'GEMINI_API_KEY sozlanmagan. backend/.env ichiga kalitingizni qo\'shing (aistudio.google.com). ' +
          'Muqobil: GROQ_API_KEY (console.groq.com/keys вЂ” bepul).'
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
              { text: fullPrompt },
              ...(options.images ?? []).map(image => ({
                inlineData: { mimeType: image.mimeType, data: image.data },
              })),
            ],
          },
        ],
        config: {
          temperature: config.temperature,
          topP: config.topP,
          topK: config.topK,
          maxOutputTokens: config.maxOutputTokens,
          ...(options.retryRateLimit === false ? { abortSignal: AbortSignal.timeout(50_000) } : {}),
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
      if (isProviderTimeout(error)) throw new AIProviderTimeout();
      // For serverless requests leave time to return a useful response before the 60s limit.
      const remaining = () => {
        const ms = 53_000 - (Date.now() - startTime);
        if (ms <= 0) throw new AIProviderTimeout();
        return ms;
      };
      const budget = () => options.retryRateLimit === false ? Math.min(25_000, remaining()) : undefined;

      // Gemini ishlamasa (kalit yo'q, kvota tugagan) вЂ” kalitlar hovuzi va bepul zaxiralar
      const fallbackOpts = {
        temperature: (options as GenerateOptions).temperature,
        maxOutputTokens: (options as GenerateOptions).maxOutputTokens,
        topP: (options as GenerateOptions).topP,
        retryRateLimit: (options as GenerateOptions).retryRateLimit,
      };
      // Text-only fallback providers must never pretend they received image inputs.
      const fallbackUserPrompt = options.images?.length
        ? `${userPrompt}\n\nVISUAL EVIDENCE LIMITATION: This fallback model cannot see the attached thumbnail images. Do not make claims about their colors, composition, illustration style, or visual details. State that visual review was unavailable.`
        : userPrompt;
      const reason = error instanceof Error ? error.message.slice(0, 160) : String(error);

      // 1) Hovuzda boshqa Gemini kaliti bo'lsa вЂ” o'sha bilan qayta urinamiz
      //    (kunlik kvota tugagan kalit keyingisiga o'tadi)
      const pool = refreshKeyPool();
      if ((!this.configured || options.retryRateLimit !== false) && (pool.length > 1 || (pool.length === 1 && !this.configured))) {
        for (let attempt = 0; attempt < Math.min(pool.length, 4); attempt += 1) {
          const key = nextKey();
          if (!key) break;
          try {
            logger.info(`Gemini kliti #${keyCursor}/${pool.length} bilan qayta urinish`);
            const retry = new GeminiClient({ apiKey: key, model: this.model });
            return await retry.generate(systemPrompt, userPrompt, options);
          } catch (retryError) {
            if (isProviderTimeout(retryError)) throw new AIProviderTimeout();
            // keyingi kalit
          }
        }
      }

      // 2) Groq (bepul, tez)
      if (shouldFallbackToGroq(error)) {
        logger.warn('Gemini ishlamadi вЂ” Groq zaxirasiga o\'tildi', { reason, responseTime });
        try {
          return await groqGenerate(systemPrompt, fallbackUserPrompt, { ...fallbackOpts, timeoutMs: budget() });
        } catch (groqError) {
          if (isProviderTimeout(groqError)) throw new AIProviderTimeout();
          logger.warn('Groq ham ishlamadi вЂ” keyingi bepul zaxira sinaladi', {
            reason: groqError instanceof Error ? groqError.message.slice(0, 160) : String(groqError),
          });
        }
      }

      // 3) FREE_AI_URL (OpenRouter/Cerebras/Mistral/GitHub Models вЂ¦ вЂ” OpenAI-mos)
      try {
        const freeUrl = resolveFreeAi(process.env.FREE_AI_URL, process.env.FREE_AI_MODEL, process.env.CLOUDFLARE_ACCOUNT_ID).url;
        let isPollinationsUrl = false;
        try { const host = new URL(freeUrl).hostname.toLowerCase(); isPollinationsUrl = host === 'pollinations.ai' || host.endsWith('.pollinations.ai'); } catch { /* no valid custom URL */ }
        const free = options.allowPollinations === false && isPollinationsUrl ? null : await freeOpenAiChat(systemPrompt, fallbackUserPrompt, { ...fallbackOpts, timeoutMs: budget() });
        if (free) return free;
      } catch (freeError) {
        if (isProviderTimeout(freeError)) throw new AIProviderTimeout();
        logger.warn('FREE_AI_URL zaxirasi ishlamadi', {
          reason: freeError instanceof Error ? freeError.message.slice(0, 160) : String(freeError),
        });
      }

      // 4) Oxirgi zaxira: Pollinations (kalitsiz)
      if (options.allowPollinations !== false && (options.pollinationsPrompt || reason.includes('GEMINI_API_KEY') || reason.includes('not configured') || shouldFallbackToGroq(error))) {
        logger.warn('Bepul Pollinations matn zaxirasi ishlatiladi');
        const compact = options.pollinationsPrompt;
        return pollinationsText(compact?.systemPrompt ?? systemPrompt, compact?.userPrompt ?? userPrompt, {
          ...fallbackOpts, maxOutputTokens: compact?.maxOutputTokens ?? fallbackOpts.maxOutputTokens, plainText: compact?.plainText, timeoutMs: budget(),
        });
      }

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
    try { return this.parseJSON<T>(response); }
    catch (error) {
      // Preserve provider identity when the anonymous service returns invalid JSON,
      // so the caller can offer the browser fallback without hiding other errors.
      if (response.provider === 'pollinations') throw new Error('Bepul matn xizmati yaroqli JSON qaytarmadi');
      throw error;
    }
  }

  parseJSON<T>(response: GenerateResponse): T & { _usage?: { promptTokens: number; candidatesTokens: number; totalTokens: number } } {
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

      /**
       * Bepul modellar (Pollinations / Groq / FREE_AI_URL) JSON'ni har xil o'raydi:
       *   ```json {вЂ¦} ```      вЂ” markdown panjara
       *   ``` {вЂ¦} ```          вЂ” tilsiz panjara
       *   "Mana javob: {вЂ¦}"    вЂ” oldida gap
       * Shuning uchun avval panjaralarni olib tashlaymiz, keyin matn ichidan eng
       * katta `{вЂ¦}` blokini ajratamiz.
       */
      // 1) Har qanday ```вЂ¦``` blokining ichi
      const fenced = response.text.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (fenced) {
        const parsed = tryParseJson(fenced[1]);
        if (parsed) return { ...(parsed as T), _usage: response.usage };
      }

      // 2) Matn ichidagi birinchi to'liq `{вЂ¦}` (qavslar balansi bo'yicha)
      const embedded = extractFirstJsonObject(response.text);
      if (embedded) {
        const parsed = tryParseJson(embedded);
        if (parsed) return { ...(parsed as T), _usage: response.usage };
      }

      throw new Error('Failed to parse Gemini response as JSON');
    }
  }

  async generateImage(options: ImageGenerationOptions): Promise<ImageGenerationResponse> {
    const startTime = Date.now();

    // 1) Gemini kaliti bo'lsa вЂ” sifatli model (bepul limit ichida)
    if ((process.env.GEMINI_API_KEY ?? '').trim()) {
      try {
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

        return { imageData: result.imageData, mimeType: result.mimeType };
      } catch (error) {
        logger.warn('Gemini rasm ishlamadi вЂ” bepul Pollinations zaxirasiga o\'tildi', {
          reason: error instanceof Error ? error.message.slice(0, 160) : String(error),
        });
      }
    }

    // 2) Kalitsiz/bepul zaxira вЂ” billing talab qilinmaydi
    const free = await generateImageFree(options.prompt, options.aspectRatio);
    logger.info('Image generated with free provider', {
      model: free.model,
      responseTime: Date.now() - startTime,
    });
    return { imageData: free.imageData, mimeType: free.mimeType };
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

