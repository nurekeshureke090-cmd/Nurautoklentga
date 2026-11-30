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
    if (text.length <= maxLength) {
      return [text];
    }

    const chunks: string[] = [];
    const sentences = text.split(/(?<=[.!?])\s+/);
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

  private async synthesizeText(
    text: string,
    voice: string,
    options: { rate?: string; volume?: string; pitch?: string } = {}
  ): Promise<{ buffer: Buffer; chunks: number }> {
    const chunks = this.splitText(text);
    const audioBuffers: Buffer[] = [];

    logger.info('Synthesizing text', {
      totalChunks: chunks.length,
      voice,
      totalLength: text.length,
    });

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const chunkBuffer = await this.synthesizeChunkWithRetry(chunk, voice, options, i + 1);
      audioBuffers.push(chunkBuffer);

      if (i < chunks.length - 1) {
        await this.sleep(500);
      }
    }

    return {
      buffer: Buffer.concat(audioBuffers),
      chunks: chunks.length,
    };
  }

  /**
   * Bitta chunk'ni retry bilan sintez qilish.
   * Edge TTS vaqti-vaqti bilan "No audio was received" beradi — 3 marta
   * ortib boruvchi kutish bilan qayta urinish butun qism yiqilishini oldini oladi.
   */
  private async synthesizeChunkWithRetry(
    chunk: string,
    voice: string,
    options: { rate?: string; volume?: string; pitch?: string },
    chunkNumber: number,
    retries: number = 3
  ): Promise<Buffer> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const communicate = new Communicate(chunk, {
          voice,
          rate: options.rate || '+0%',
          volume: options.volume || '+0%',
          pitch: options.pitch || '+0Hz',
        });

        const chunkBuffers: Buffer[] = [];

        for await (const c of communicate.stream()) {
          if (c.type === 'audio' && c.data) {
            chunkBuffers.push(c.data);
          }
        }

        if (chunkBuffers.length === 0) {
          throw new Error('No audio was received.');
        }

        if (attempt > 1) {
          logger.info(`Chunk ${chunkNumber} synthesized on attempt ${attempt}`);
        }
        return Buffer.concat(chunkBuffers);
      } catch (error) {
        lastError = error;
        if (attempt < retries) {
          const delayMs = 1500 * attempt;
          logger.warn(`Chunk ${chunkNumber} attempt ${attempt} failed, retrying in ${delayMs}ms`, {
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          await this.sleep(delayMs);
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(`No audio data for chunk ${chunkNumber}`);
  }

  getSupportedLanguages() {
    return {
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
    language: SupportedLanguage = 'en',
    customText?: string
  ): Promise<{ filePath: string; audioUrl: string; size: number; chunks: number }> {
    const startTime = Date.now();

    try {
      await fs.mkdir(AUDIO_DIR, { recursive: true });

      const text = customText || DEMO_TEXTS[language];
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
    language: SupportedLanguage = 'en',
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
      voice = VOICES.en[0].id,
      language = 'en',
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
    const eligible = script.structure.filter((part: any) => (part.audio || part.content || '').trim());
    let done = 0;
    onProgress?.(0, eligible.length, 'Ovoz sintezi boshlandi');

    for (const part of script.structure) {
      const text = part.audio || part.content || '';
      if (!text.trim()) continue;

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
      await this.sleep(1000);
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
