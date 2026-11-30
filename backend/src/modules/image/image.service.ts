import fs from 'fs/promises';
import path from 'path';
import { GeminiClient } from '../ai/gemini.client.js';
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
const SECONDS_PER_SHOT = 10;
const MIN_SHOTS_PER_PART = 2;
const MAX_SHOTS_PER_PART = 10;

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
   * davomiylik / SECONDS_PER_SHOT (2..10 oralig'ida).
   */
  private planShotCount(partDurationSeconds: number, requested?: number): number {
    if (requested && requested > 0) {
      return Math.min(Math.max(Math.round(requested), 1), 12);
    }

    const byDuration = Math.ceil((partDurationSeconds || 30) / SECONDS_PER_SHOT);
    return Math.min(Math.max(byDuration, MIN_SHOTS_PER_PART), MAX_SHOTS_PER_PART);
  }

  /** Asosiy promptni rakurs varianti bilan kengaytirish */
  private buildShotPrompt(baseVisual: string, shotIndex: number, totalShots: number): string {
    const angle = SHOT_ANGLES[shotIndex % SHOT_ANGLES.length];
    const continuity =
      totalShots > 1 ? ` Same scene, same location, same characters, shot ${shotIndex + 1} of ${totalShots}.` : '';

    return `Cinematic 4K, YouTube thumbnail quality, ${baseVisual}, horror atmosphere, dramatic lighting, high contrast, photorealistic, movie poster style, 16:9 aspect ratio, ${angle}.${continuity}`;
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
   * Faqat promptlarni generatsiya qilish — rasm yaratmasdan.
   * Frontend Google AI Flow orqali mijozning o'z API kaliti bilan ishlaydi.
   */
  generatePrompts(request: ImageGenerationRequest): {
    prompts: Array<{ partNumber: number; shotIndex: number; prompt: string; visual: string }>;
    plan: Array<{ partNumber: number; shotCount: number }>;
  } {
    const structure = request.script?.structure ?? [];
    const prompts: Array<{ partNumber: number; shotIndex: number; prompt: string; visual: string }> = [];
    const plan: Array<{ partNumber: number; shotCount: number }> = [];

    for (const part of structure) {
      const duration = part.durationSeconds ?? 30;
      const shotCount = this.planShotCount(duration, request.shotsPerPart);
      plan.push({ partNumber: part.part, shotCount });

      for (let i = 0; i < shotCount; i++) {
        prompts.push({
          partNumber: part.part,
          shotIndex: i,
          prompt: this.buildShotPrompt(part.visual, i, shotCount),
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
