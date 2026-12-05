import fs from 'fs/promises';
import path from 'path';
import { GeminiClient, pollinationsText } from '../ai/gemini.client.js';
import { type ImageGenerationRequest, type ImageGenerationResponse, type ImagePart } from './image.types.js';
import { logger } from '../../utils/logger.js';

const IMAGES_DIR = path.join(process.cwd(), 'storage', 'images');

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
};

/** Bitta qism ichida kadrlarni xilma-xil qilish uchun rakurslar */
const SHOT_ANGLES = [
  'wide establishing shot, full environment visible',
  'medium shot, subject centered, shallow depth of field',
  'close-up on the most frightening detail',
  'low angle shot looking up, threatening atmosphere',
  'shot from behind the subject, looking into the darkness',
  'extreme close-up, partial shadow across the frame',
  'distant silhouette in a long corridor, heavy fog',
  'high angle shot looking down, subject small in the frame',
  'over-the-shoulder framing, blurred foreground object',
  'flickering light source, harsh shadows on the walls',
];

/** Bir kadr taxminan necha sekund ko'rinadi (kadr zichligi) */
const SECONDS_PER_SHOT = Number(process.env.SECONDS_PER_SHOT ?? 6);
const MIN_SHOTS_PER_PART = 2;
const MAX_SHOTS_PER_PART = Number(process.env.MAX_SHOTS_PER_PART ?? 24);

/** Parallel generatsiya — Gemini rate limitiga tushmaslik uchun 3 ta */
const CONCURRENCY = 3;

export class ImageService {
  private geminiClient: GeminiClient;

  constructor(geminiClient: GeminiClient) {
    this.geminiClient = geminiClient;
  }

  /**
   * Gemini base64 data-URI qaytaradi (bir necha MB). Uni diskka yozib, o'rniga
   * `/storage/images/<file>` yo'lini qaytaramiz — shundagina video generatsiya
   * (FFmpeg) rasmni fayl sifatida o'qiy oladi va javob hajmi kichik qoladi.
   */
  async persistImage(dataUri: string, partNumber: number, shotIndex: number): Promise<string> {
    const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is.exec(dataUri);
    if (!match) return dataUri; // allaqachon URL yoki boshqa format — tegilmaydi

    const [, mimeType, base64] = match;
    const ext = MIME_EXTENSIONS[mimeType.toLowerCase()] ?? 'png';
    const fileName = `part-${partNumber}-shot-${shotIndex + 1}-${Date.now()}.${ext}`;
    const filePath = path.join(IMAGES_DIR, fileName);

    await fs.mkdir(IMAGES_DIR, { recursive: true });
    await fs.writeFile(filePath, Buffer.from(base64, 'base64'));

    return `/storage/images/${fileName}`;
  }

  /**
   * Qism uchun nechta kadr kerak: foydalanuvchi tanlagan qiymat yoki
   * davomiylik / SECONDS_PER_SHOT.
   *
   * Chegaralar 10 daqiqalik videoda 100+ kadr chiqishi uchun tanlangan:
   * 600s / 6s = 100 kadr. SECONDS_PER_SHOT va MAX_SHOTS_PER_PART env
   * orqali o'zgartiriladi.
   */
  private planShotCount(partDurationSeconds: number, requested?: number, secondsPerShot?: number): number {
    if (requested && requested > 0) {
      return Math.min(Math.max(Math.round(requested), 1), MAX_SHOTS_PER_PART);
    }

    const byDuration = Math.ceil((partDurationSeconds || 30) / (secondsPerShot ?? SECONDS_PER_SHOT));
    return Math.min(Math.max(byDuration, MIN_SHOTS_PER_PART), MAX_SHOTS_PER_PART);
  }

  /** Asosiy promptni rakurs varianti bilan kengaytirish (toza sahna tavsifi, #01..#NN shablon uchun) */
  private buildShotPrompt(baseVisual: string, shotIndex: number, _totalShots: number): string {
    const cleaned = baseVisual
      .replace(/^Cinematic 4K,\s*YouTube thumbnail quality,\s*/i, '')
      .replace(/Same scene,.*$/i, '')
      .trim();
    if (shotIndex === 0) return cleaned;
    const angle = SHOT_ANGLES[shotIndex % SHOT_ANGLES.length];
    return `${cleaned}, ${angle}`;
  }

  /** Cheklangan parallellik bilan bajarish (rate limit uchun) */
  private async mapWithConcurrency<T, R>(
    items: T[],
    limit: number,
    worker: (item: T, index: number) => Promise<R>
  ): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let cursor = 0;

    const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (cursor < items.length) {
        const index = cursor++;
        results[index] = await worker(items[index], index);
      }
    });

    await Promise.all(runners);
    return results;
  }

  /**
   * Har bir kadr uchun kinematografik prompt yozdirish (bepul Pollinations).
   *
   * Butun skript uchun BITTA so'rov yuboriladi: Pollinations'da so'rovlar
   * orasida kutish bor, shuning uchun qismlab so'rash sekin bo'lardi, va
   * bitta so'rov kadrlar o'rtasida izchillikni ham yaxshilaydi.
   *
   * Qaytgan natija tekshiriladi; biror qism tushib qolsa yoki javob
   * buzuq bo'lsa — o'sha qism shablon bilan to'ldiriladi.
   */
  private async writePromptsWithAI(
    parts: Array<{ part: number; visual: string; shotCount: number }>,
  ): Promise<Map<number, string[]>> {
    const result = new Map<number, string[]>();

    if (process.env.AI_SHOT_PROMPTS === 'false') return result;

    const system = [
      'You are a cinematographer writing prompts for an AI image generator.',
      'For each scene you receive a visual description and how many shots are needed.',
      'Write one prompt per shot. Each shot must show the SAME scene from a different',
      'angle, distance or focus — never a different place or moment.',
      '',
      'Each prompt: one line, English, 25-45 words. Name the camera framing, the',
      'lighting, the mood and the key detail in frame. Be concrete and visual.',
      'No camera brands, no lens model numbers, no text or letters in the image,',
      'no watermarks, no numbering, no commentary.',
      '',
      'Reply with ONLY a JSON object: keys are the scene numbers as strings,',
      'values are arrays of prompt strings. Nothing before or after the JSON.',
    ].join('\n');

    const user = JSON.stringify(
      { scenes: parts.map((p) => ({ scene: p.part, visual: p.visual, shots: p.shotCount })) },
      null,
      1,
    );

    try {
      const res = await pollinationsText(system, user, {
        temperature: 0.85,
        maxOutputTokens: 8000,
      });

      // Javob ```json ... ``` ichida kelishi mumkin
      const raw = res.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
      const start = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      if (start < 0 || end <= start) throw new Error('JSON topilmadi');

      const parsed = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;

      for (const p of parts) {
        const list = parsed[String(p.part)];
        if (!Array.isArray(list)) continue;

        const clean = list
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 15)
          .map((x) => x.trim().replace(/^\s*\d+[.)]\s*/, ''));

        // Kerakli sondan kam bo'lsa ishlatmaymiz — qolgani shablondan to'ladi
        if (clean.length >= p.shotCount) {
          result.set(p.part, clean.slice(0, p.shotCount));
        }
      }

      logger.info('Kadr promptlari AI bilan yozildi', {
        qismlar: parts.length,
        aiBilan: result.size,
        shablonBilan: parts.length - result.size,
      });
    } catch (error) {
      logger.warn('AI prompt yozish ishlamadi — shablon ishlatiladi', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    return result;
  }

  /**
   * Faqat promptlarni generatsiya qilish — rasm yaratmasdan.
   * Frontend Flow orqali mijozning o'z hisobida rasm yaratadi.
   */
  async generatePrompts(request: ImageGenerationRequest): Promise<{
    prompts: Array<{ partNumber: number; shotIndex: number; prompt: string; visual: string }>;
    plan: Array<{ partNumber: number; shotCount: number }>;
  }> {
    const structure = request.script?.structure ?? [];
    const prompts: Array<{ partNumber: number; shotIndex: number; prompt: string; visual: string }> = [];
    const plan: Array<{ partNumber: number; shotCount: number }> = [];

    const planned = structure.map((part) => ({
      part: part.part,
      visual: part.visual,
      shotCount: this.planShotCount(part.durationSeconds ?? 30, request.shotsPerPart, request.secondsPerShot),
    }));

    const aiPrompts = await this.writePromptsWithAI(planned);

    for (const part of structure) {
      const entry = planned.find((p) => p.part === part.part);
      const shotCount = entry?.shotCount ?? 1;
      plan.push({ partNumber: part.part, shotCount });

      const written = aiPrompts.get(part.part);

      for (let i = 0; i < shotCount; i++) {
        prompts.push({
          partNumber: part.part,
          shotIndex: i,
          prompt: written?.[i] ?? this.buildShotPrompt(part.visual, i, shotCount),
          visual: part.visual,
        });
      }
    }

    return { prompts, plan };
  }

  async generateImages(
    request: ImageGenerationRequest,
    onProgress?: (done: number, total: number, message?: string) => void
  ): Promise<ImageGenerationResponse> {
    const startTime = Date.now();

    const structure = request.script?.structure ?? [];

    logger.info('Starting image generation', {
      title: request.script?.title,
      totalParts: structure.length,
      shotsPerPart: request.shotsPerPart ?? 'auto',
    });

    try {
      // Har bir qism uchun kadr rejasi
      const plan: Array<{ partNumber: number; prompts: string[] }> = [];
      const baseVisualsByPart = new Map<number, string>();

      for (const part of structure) {
        baseVisualsByPart.set(part.part, part.visual);
        const duration = part.durationSeconds ?? 30;
        const shotCount = this.planShotCount(duration, request.shotsPerPart);

        plan.push({
          partNumber: part.part,
          prompts: Array.from({ length: shotCount }, (_, i) =>
            this.buildShotPrompt(part.visual, i, shotCount)
          ),
        });
      }

      // Barcha kadrlarni bitta tekis ro'yxatga yoyamiz — parallel generatsiya uchun
      const jobs: Array<{ partNumber: number; shotIndex: number; prompt: string }> = [];
      for (const item of plan) {
        item.prompts.forEach((prompt, index) => {
          jobs.push({ partNumber: item.partNumber, shotIndex: index, prompt });
        });
      }

      logger.info(`Generating ${jobs.length} shots in total`, {
        parts: plan.length,
        concurrency: CONCURRENCY,
      });

      let failed = 0;
      let done = 0;
      onProgress?.(0, jobs.length, `${jobs.length} kadr generatsiya qilinadi`);

      const generated = await this.mapWithConcurrency(jobs, CONCURRENCY, async (job) => {
        try {
          const imageResult = await this.geminiClient.generateImage({ prompt: job.prompt });
          const url = await this.persistImage(imageResult.imageData, job.partNumber, job.shotIndex);
          done += 1;
          onProgress?.(done, jobs.length, `${done}/${jobs.length} kadr tayyor`);
          logger.info(`Shot ready part ${job.partNumber} #${job.shotIndex + 1}`, { url });
          return { ...job, url };
        } catch (error) {
          failed += 1;
          done += 1;
          onProgress?.(done, jobs.length, `${done}/${jobs.length} kadr (1 ta xato)`);
          logger.warn(`Shot failed part ${job.partNumber} #${job.shotIndex + 1}, skipping`, {
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          return { ...job, url: '' };
        }
      });

      // Qismlarga qayta guruhlash
      const shotsByPart = new Map<number, string[]>();
      const promptByPart = new Map<number, string[]>();
      for (const item of generated) {
        if (!item.url) continue;
        const shots = shotsByPart.get(item.partNumber) ?? [];
        shots.push(item.url);
        shotsByPart.set(item.partNumber, shots);

        const prompts = promptByPart.get(item.partNumber) ?? [];
        prompts.push(item.prompt);
        promptByPart.set(item.partNumber, prompts);
      }

      const imageParts: ImagePart[] = [];
      for (const part of structure) {
        const shots = shotsByPart.get(part.part) ?? [];
        if (shots.length === 0) {
          logger.warn(`No shots generated for part ${part.part} — part skipped`);
          continue;
        }

        imageParts.push({
          ...part,
          visual: baseVisualsByPart.get(part.part) ?? part.visual,
          imagePrompt: promptByPart.get(part.part)?.[0] ?? '',
          imageUrl: shots[0],
          shots,
          shotPrompts: promptByPart.get(part.part) ?? [],
        });
      }

      if (imageParts.length === 0) {
        throw new Error('Hech qanday kadr generatsiya qilinmadi. Gemini javobini tekshiring.');
      }

      const totalShots = imageParts.reduce((sum, p) => sum + (p.shots?.length ?? 0), 0);
      const executionTime = Date.now() - startTime;

      logger.info('Images generated successfully', {
        totalImages: imageParts.length,
        totalShots,
        failedShots: failed,
        executionTime,
      });

      return {
        images: imageParts,
        totalImages: totalShots,
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      logger.error('Failed to generate images', {
        title: request.script?.title,
        error: error instanceof Error ? error.message : 'Unknown error',
        executionTime,
      });
      throw error;
    }
  }
}
