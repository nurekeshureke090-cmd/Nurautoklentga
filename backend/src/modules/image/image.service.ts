import fs from 'fs/promises';
import path from 'path';
import { GeminiClient, pollinationsText } from '../ai/gemini.client.js';
import { type ImageGenerationRequest, type ImageGenerationResponse, type ImagePart } from './image.types.js';
import { logger } from '../../utils/logger.js';
import { fallbackBeatPrompt, splitNarrationIntoBeats } from './shot-beats.js';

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
   * Har bir kadr uchun prompt yozdirish (bepul Pollinations).
   *
   * Har kadr ovozning aniq bir bo'lagiga (beat) bog'langan: prompt aynan shu
   * bo'lakda aytilgan voqea, odam, joy va davrni ko'rsatishi kerak. Video
   * sarlavhasi ham beriladi — shunda rasmlar mavzudan chetga chiqmaydi
   * (masalan, har kadrda umumiy xarita yoki stol atrofidagi generallar).
   *
   * Butun skript uchun BITTA so'rov yuboriladi. Biror qism tushib qolsa yoki
   * javob buzuq bo'lsa — o'sha qism bo'lak matnidan shablon bilan to'ladi.
   */
  private async writePromptsWithAI(
    title: string,
    hook: string,
    parts: Array<{ part: number; visual: string; beats: string[] }>,
  ): Promise<Map<number, string[]>> {
    const result = new Map<number, string[]>();

    if (process.env.AI_SHOT_PROMPTS === 'false') return result;

    const system = [
      'You write prompts for an AI image generator that illustrates a narrated YouTube video.',
      'You get the video title and, for each scene, the narration split into numbered beats.',
      'Write exactly ONE prompt per beat, in the same order. Each image is on screen while',
      'its beat is spoken, so it must show literally what THAT beat says: the same people,',
      'place, object, action and moment. Consecutive beats are different moments — do not',
      'repeat the same composition.',
      '',
      'Rules:',
      '- Name concrete subjects from the title and narration (real names, nation, city,',
      '  ship, uniform, year/era). Never write "a general", "a map", "soldiers" generically',
      '  when the narration names who or what it is.',
      '- Do NOT show maps, war tables or officers studying plans unless the beat itself',
      '  talks about a map, a plan or a meeting.',
      '- If a beat is abstract (a number, a feeling, a conclusion), show the concrete scene',
      '  from the story that best represents it.',
      '- Each prompt: one line, English, 25-50 words. Include framing and lighting.',
      '- No text or letters in the image, no watermarks, no numbering, no commentary.',
      '',
      'Reply with ONLY a JSON object: keys are scene numbers as strings, values are arrays',
      'of prompt strings, one per beat. Nothing before or after the JSON.',
    ].join('\n');

    const user = JSON.stringify(
      {
        title,
        hook: hook.slice(0, 300),
        scenes: parts.map((p) => ({
          scene: p.part,
          setting: p.visual.slice(0, 240),
          beats: p.beats,
        })),
      },
      null,
      1,
    );

    try {
      const res = await pollinationsText(system, user, {
        temperature: 0.6,
        maxOutputTokens: 16000,
        // Frontend 30s kutadi — undan oldin shablonga o'tamiz
        timeoutMs: 25_000,
        retryRateLimit: false,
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

        // Soni bo'laklar soniga teng bo'lmasa — tartib buziladi, ishlatmaymiz
        if (clean.length === p.beats.length) {
          result.set(p.part, clean);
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
   *
   * Har bir prompt bilan `beatText` qaytadi — shu rasm ekranda turganda
   * o'qiladigan ovoz bo'lagi. Montaj kadr vaqtini shu bo'lak uzunligidan oladi.
   */
  async generatePrompts(request: ImageGenerationRequest): Promise<{
    prompts: Array<{ partNumber: number; shotIndex: number; prompt: string; visual: string; beatText: string }>;
    plan: Array<{ partNumber: number; shotCount: number }>;
  }> {
    const structure = request.script?.structure ?? [];
    const title = request.script?.title ?? '';
    const prompts: Array<{ partNumber: number; shotIndex: number; prompt: string; visual: string; beatText: string }> = [];
    const plan: Array<{ partNumber: number; shotCount: number }> = [];

    const planned = structure.map((part) => {
      const narration = (part.audio || '').trim() || (part.content || '').trim();
      const wanted = this.planShotCount(part.durationSeconds ?? 30, request.shotsPerPart, request.secondsPerShot);
      const beats = splitNarrationIntoBeats(narration, wanted);
      return {
        part: part.part,
        visual: part.visual || '',
        // Matn bo'lmasa (eski skript) — qism davomiyligiga yetadigan kadrlar
        // soni saqlanadi (aks holda 35 s qism bitta rasm bilan qolardi).
        beats: beats.length ? beats : Array.from({ length: wanted }, () => part.visual || title),
        fromNarration: beats.length > 0,
      };
    });

    const aiPrompts = await this.writePromptsWithAI(title, request.script?.hook ?? '', planned);

    for (const entry of planned) {
      plan.push({ partNumber: entry.part, shotCount: entry.beats.length });
      const written = aiPrompts.get(entry.part);

      entry.beats.forEach((beat, i) => {
        prompts.push({
          partNumber: entry.part,
          shotIndex: i,
          prompt: written?.[i] ?? (entry.fromNarration
            ? fallbackBeatPrompt({ title, beat, visual: entry.visual })
            : this.buildShotPrompt(entry.visual || beat, i, entry.beats.length)),
          visual: entry.visual,
          // Montaj bo'laklarni ovoz matni bilan solishtiradi — matnsiz qismda bo'sh
          beatText: entry.fromNarration ? beat : '',
        });
      });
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

        // Har kadr ovozning o'z bo'lagini ko'rsatadi (matn bo'lmasa — eski rakurs usuli)
        const narration = (part.audio || '').trim() || (part.content || '').trim();
        const beats = splitNarrationIntoBeats(narration, shotCount);
        plan.push({
          partNumber: part.part,
          prompts: beats.length
            ? beats.map((beat) => fallbackBeatPrompt({ title: request.script?.title, beat, visual: part.visual }))
            : Array.from({ length: shotCount }, (_, i) => this.buildShotPrompt(part.visual, i, shotCount)),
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

