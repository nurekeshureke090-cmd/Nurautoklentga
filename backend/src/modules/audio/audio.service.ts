import { Communicate, VoicesManager } from 'edge-tts-universal';
import fs from 'fs/promises';
import path from 'path';
import { logger } from '../../utils/logger.js';
import {
  type AudioGenerationRequest,
  type AudioGenerationResponse,
  type AudioPart,
  type SupportedLanguage,
  VOICES,
  DEMO_TEXTS,
} from './audio.types.js';

const AUDIO_DIR = path.join(process.cwd(), 'storage', 'audio');
const MAX_CHUNK_LENGTH = 2000;

export class AudioService {
  private splitText(text: string, maxLength: number = MAX_CHUNK_LENGTH): string[] {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (!cleaned) return [];
    if (cleaned.length <= maxLength) {
      return [cleaned];
    }

    const chunks: string[] = [];
    const sentences = cleaned.split(/(?<=[.!?।;:\n])\s+/);
    let current = '';

    for (const sentence of sentences) {
      if ((current + ' ' + sentence).trim().length > maxLength) {
        if (current.trim()) chunks.push(current.trim());
        current = sentence;
      } else {
        current += (current ? ' ' : '') + sentence;
      }
    }

    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }

  private findVoiceMeta(voice: string) {
    for (const [lang, list] of Object.entries(VOICES)) {
      const found = list.find((v) => v.id === voice);
      if (found) return { ...found, lang: lang as SupportedLanguage };
    }
    return { ...VOICES.uz[0], lang: 'uz' as SupportedLanguage };
  }

  private async synthesizeGoogleTranslateTts(
    text: string,
    tl: string,
    slow = false
  ): Promise<{ buffer: Buffer; chunks: number }> {
    const chunks = this.splitText(text, 175);
    const buffers: Buffer[] = [];
    const speed = slow ? '0.3' : '1';

    for (const chunk of chunks) {
      const urls = [
        `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(
          tl
        )}&ttsspeed=${speed}&q=${encodeURIComponent(chunk)}`,
        `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
          tl
        )}&ttsspeed=${speed}&q=${encodeURIComponent(chunk)}`,
      ];

      let chunkBuffer: Buffer | null = null;
      for (const url of urls) {
        try {
          const res = await fetch(url, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              Referer: 'https://translate.google.com/',
            },
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          if (arr.byteLength > 200) {
            chunkBuffer = Buffer.from(arr);
            break;
          }
        } catch {
          // try next endpoint
        }
      }

      if (!chunkBuffer) {
        throw new Error(`Google TTS failed for tl=${tl}`);
      }
      buffers.push(chunkBuffer);
    }

    return {
      buffer: Buffer.concat(buffers),
      chunks: chunks.length,
    };
  }

  private async synthesizeStreamElementsPolly(
    text: string,
    pollyVoice: string
  ): Promise<{ buffer: Buffer; chunks: number }> {
    const chunks = this.splitText(text, 260);
    const buffers: Buffer[] = [];

    for (const chunk of chunks) {
      const url = `https://api.streamelements.com/kappa/v2/speech?voice=${encodeURIComponent(
        pollyVoice
      )}&text=${encodeURIComponent(chunk)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`StreamElements HTTP ${res.status}`);
      }
      const arr = await res.arrayBuffer();
      if (arr.byteLength < 256) {
        throw new Error('StreamElements returned empty audio');
      }
      buffers.push(Buffer.from(arr));
    }

    return {
      buffer: Buffer.concat(buffers),
      chunks: chunks.length,
    };
  }

  private async synthesizeText(
    text: string,
    voice: string,
    options: { rate?: string; volume?: string; pitch?: string } = {}
  ): Promise<{ buffer: Buffer; chunks: number }> {
    const meta = this.findVoiceMeta(voice);

    // 1. Try Microsoft Edge Neural TTS
    try {
      const chunks = this.splitText(text);
      const audioBuffers: Buffer[] = [];

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const chunkBuffer = await this.synthesizeChunkWithRetry(chunk, voice, options, i + 1, 2);
        audioBuffers.push(chunkBuffer);
      }

      return {
        buffer: Buffer.concat(audioBuffers),
        chunks: chunks.length,
      };
    } catch (edgeErr) {
      logger.warn('Edge TTS failed, falling back to free TTS providers', {
        voice,
        error: edgeErr instanceof Error ? edgeErr.message : 'Unknown error',
      });
    }

    // 2. Try StreamElements Polly if available
    if (meta.pollyVoice) {
      try {
        return await this.synthesizeStreamElementsPolly(text, meta.pollyVoice);
      } catch (pollyErr) {
        logger.warn('StreamElements TTS failed, falling back to Google TTS', {
          voice: meta.pollyVoice,
          error: pollyErr instanceof Error ? pollyErr.message : 'Unknown error',
        });
      }
    }

    // 3. Fallback to Google Translate Free TTS
    const slow = options.rate ? parseInt(options.rate, 10) <= -20 : false;
    const tl = meta.googleTl || meta.lang || 'uz';
    return await this.synthesizeGoogleTranslateTts(text, tl, slow);
  }

  private async synthesizeChunkWithRetry(
    chunk: string,
    voice: string,
    options: { rate?: string; volume?: string; pitch?: string },
    chunkNumber: number,
    retries: number = 3
  ): Promise<Buffer> {
    let lastError: unknown;

    // Edge TTS WebSocket orqali ishlaydi va javob kelmasa cheksiz osilib
    // qolishi mumkin (masalan tarmoq WebSocket'ni o'tkazmasa). Timeout
    // bo'lmasa butun ovoz ishi muzlab qolardi — shuning uchun vaqt chegarasi
    // qo'yamiz va zaxira provayderlarga o'tishga imkon beramiz.
    const timeoutMs = Number(process.env.EDGE_TTS_TIMEOUT_MS ?? 60_000);

    const readStream = async (communicate: InstanceType<typeof Communicate>): Promise<Buffer[]> => {
      const buffers: Buffer[] = [];
      for await (const c of communicate.stream()) {
        if (c.type === 'audio' && c.data) {
          buffers.push(c.data);
        }
      }
      return buffers;
    };

    for (let attempt = 1; attempt <= retries; attempt++) {
      let timer: ReturnType<typeof setTimeout> | undefined;

      try {
        const communicate = new Communicate(chunk, {
          voice,
          rate: options.rate || '+0%',
          volume: options.volume || '+0%',
          pitch: options.pitch || '+0Hz',
        });

        const chunkBuffers = await Promise.race([
          readStream(communicate),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`Edge TTS ${Math.round(timeoutMs / 1000)}s ichida javob bermadi`)),
              timeoutMs,
            );
          }),
        ]);

        if (chunkBuffers.length === 0) {
          throw new Error('No audio was received.');
        }

        return Buffer.concat(chunkBuffers);
      } catch (error) {
        lastError = error;
        if (attempt < retries) {
          await this.sleep(1000 * attempt);
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(`No audio data for chunk ${chunkNumber}`);
  }

  getSupportedLanguages() {
    return {
      uz: { name: "O'zbekcha", voices: VOICES.uz },
      en: { name: 'English', voices: VOICES.en },
      ru: { name: 'Русский', voices: VOICES.ru },
      es: { name: 'Español', voices: VOICES.es },
    };
  }

  async listVoices(filters?: {
    language?: string;
    locale?: string;
    gender?: 'Male' | 'Female';
  }): Promise<any[]> {
    try {
      const voicesManager = await VoicesManager.create();
      const criteria: any = {};
      if (filters?.language) criteria.Language = filters.language;
      if (filters?.locale) criteria.Locale = filters.locale;
      if (filters?.gender) criteria.Gender = filters.gender;

      const voices = voicesManager.find(criteria);

      return voices.map(v => ({
        shortName: v.ShortName,
        name: v.FriendlyName,
        locale: v.Locale,
        gender: v.Gender,
        language: v.Language,
      }));
    } catch (error) {
      logger.error('Error listing voices:', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return [];
    }
  }

  async generateDemo(
    voice: string,
    language: SupportedLanguage = 'uz',
    customText?: string
  ): Promise<{ filePath: string; audioUrl: string; size: number; chunks: number }> {
    const startTime = Date.now();

    try {
      await fs.mkdir(AUDIO_DIR, { recursive: true });

      const text = customText || DEMO_TEXTS[language] || DEMO_TEXTS.uz;
      const fileName = `demo-${voice}-${Date.now()}.mp3`;
      const filePath = path.join(AUDIO_DIR, fileName);

      const { buffer, chunks } = await this.synthesizeText(text, voice);
      await fs.writeFile(filePath, buffer);

      logger.info('Demo generated', {
        voice,
        language,
        size: buffer.length,
        chunks,
        responseTime: Date.now() - startTime,
      });

      return {
        filePath,
        audioUrl: `/storage/audio/${fileName}`,
        size: buffer.length,
        chunks,
      };
    } catch (error) {
      logger.error('Error generating demo:', {
        voice,
        language,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  async generateVoiceover(
    text: string,
    partNumber: number,
    voice: string,
    language: SupportedLanguage = 'uz',
    options: { rate?: string; volume?: string; pitch?: string } = {}
  ): Promise<{ filePath: string; size: number; chunks: number }> {
    const startTime = Date.now();

    try {
      await fs.mkdir(AUDIO_DIR, { recursive: true });

      const fileName = `part-${partNumber}-${language}-${Date.now()}.mp3`;
      const filePath = path.join(AUDIO_DIR, fileName);

      const { buffer, chunks } = await this.synthesizeText(text, voice, options);
      await fs.writeFile(filePath, buffer);

      logger.info('Voiceover generated', {
        part: partNumber,
        voice,
        language,
        size: buffer.length,
        chunks,
        responseTime: Date.now() - startTime,
      });

      return { filePath, size: buffer.length, chunks };
    } catch (error) {
      logger.error('Error generating voiceover:', {
        part: partNumber,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  async generateVoiceoverFromScript(
    request: AudioGenerationRequest,
    onProgress?: (done: number, total: number, message?: string) => void
  ): Promise<AudioGenerationResponse> {
    const startTime = Date.now();
    const {
      script,
      voice = VOICES.uz[0].id,
      language = 'uz',
      rate,
      volume,
      pitch,
    } = request;

    if (!script?.structure || !Array.isArray(script.structure)) {
      throw new Error('Invalid script structure');
    }

    logger.info('Starting voiceover generation', {
      title: script.title,
      totalParts: script.structure.length,
      voice,
      language,
    });

    const parts: AudioPart[] = [];
    let totalSize = 0;
    const eligible = script.structure.filter((part: any) => (part.content || part.audio || '').trim());
    let done = 0;
    onProgress?.(0, eligible.length, 'Ovoz sintezi boshlandi');

    for (const part of script.structure) {
      const contentText = (part.content || '').trim();
      const audioText = (part.audio || '').trim();
      const text = contentText.length >= audioText.length ? contentText : audioText;
      if (!text) continue;

      const { filePath, size, chunks } = await this.generateVoiceover(
        text,
        part.part,
        voice,
        language,
        { rate, volume, pitch }
      );

      done += 1;
      onProgress?.(done, eligible.length, `${done}/${eligible.length} qism ovozlandi`);

      parts.push({
        part: part.part,
        text,
        voice,
        language,
        audioPath: filePath,
        audioUrl: `/storage/audio/${path.basename(filePath)}`,
        format: 'mp3',
        size,
        chunks,
      });

      totalSize += size;
    }

    logger.info('Voiceover generation completed', {
      title: script.title,
      totalParts: parts.length,
      totalSize,
      executionTime: Date.now() - startTime,
    });

    return {
      parts,
      totalParts: parts.length,
      totalSize,
      language,
      generatedAt: new Date().toISOString(),
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
