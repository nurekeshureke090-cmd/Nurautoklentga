import { GeminiClient } from '../ai/gemini.client.js';
import { ScriptPromptBuilder } from './prompts/script.prompt.js';
import { 
  type ScriptRequest,
  type ScriptResponse,
  type Script,
  type ScriptPart
} from './script.types.js';
import { logger } from '../../utils/logger.js';

export class ScriptService {
  private geminiClient: GeminiClient;
  private promptBuilder: ScriptPromptBuilder;

  constructor(geminiClient: GeminiClient) {
    this.geminiClient = geminiClient;
    this.promptBuilder = new ScriptPromptBuilder();
  }

  async generateScript(request: ScriptRequest): Promise<ScriptResponse> {
    const startTime = Date.now();

    logger.info('Starting script generation', {
      title: request.idea.title,
    });

    try {
      const systemPrompt = this.promptBuilder.buildSystemPrompt();
      const userPrompt = this.promptBuilder.buildUserPrompt(
        request.idea,
        request.research,
        request.analysis
      );

      const response = await this.geminiClient.generateJSON<{ script: Script }>(
        systemPrompt,
        userPrompt,
        {
          temperature: 0.7,
          // 12-16 qismli, 10-15 daqiqalik skript ~4000+ so'z bo'ladi — 8192 token kam
          maxOutputTokens: 32768,
          topP: 0.9,
        }
      );

      if (!response || !response.script) {
        throw new Error('Failed to generate script');
      }

      const validatedScript = this.validateScript(response.script);

      const executionTime = Date.now() - startTime;

      logger.info('Script generated successfully', {
        title: validatedScript.title,
        wordCount: validatedScript.metadata.wordCount,
        executionTime,
      });

      return { script: validatedScript };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      logger.error('Failed to generate script', {
        title: request.idea.title,
        error: error instanceof Error ? error.message : 'Unknown error',
        executionTime,
      });
      throw error;
    }
  }

  private validateScript(script: any): Script {
    if (!script.title || typeof script.title !== 'string') {
      throw new Error('Invalid script: missing title');
    }
    if (!script.hook || typeof script.hook !== 'string') {
      throw new Error('Invalid script: missing hook');
    }
    if (!Array.isArray(script.structure) || script.structure.length === 0) {
      throw new Error('Invalid script: missing structure');
    }

    const validParts: ScriptPart[] = [];
    for (const part of script.structure) {
      if (!part.content || typeof part.content !== 'string') continue;
      if (!part.visual || typeof part.visual !== 'string') continue;
      if (!part.audio || typeof part.audio !== 'string') continue;
      if (!part.tone || typeof part.tone !== 'string') continue;
      if (!part.timecode || typeof part.timecode !== 'string') continue;
      if (!part.type || typeof part.type !== 'string') continue;

      const narration = part.audio.trim();
      const estimated = estimateSeconds(narration);

      validParts.push({
        part: validParts.length + 1,
        timecode: part.timecode,
        type: part.type,
        content: part.content,
        visual: part.visual,
        audio: narration,
        tone: part.tone,
        // Model noto'g'ri/yo'q qiymat bersa ham kadr soni to'g'ri hisoblanishi uchun
        durationSeconds:
          typeof part.durationSeconds === 'number' && part.durationSeconds > 0
            ? Math.round(part.durationSeconds)
            : estimated,
      });
    }

    const narrationWords = validParts.reduce((sum, p) => sum + countWords(p.audio), 0);
    const totalSeconds = validParts.reduce((sum, p) => sum + (p.durationSeconds ?? 0), 0);

    return {
      title: script.title,
      hook: script.hook,
      structure: validParts,
      metadata: {
        totalDuration:
          script.metadata?.totalDuration || formatDurationLabel(totalSeconds),
        wordCount: script.metadata?.wordCount || narrationWords,
        estimatedWordsPerMinute: script.metadata?.estimatedWordsPerMinute || 156,
        tone: script.metadata?.tone || 'Suspenseful',
        difficulty: script.metadata?.difficulty || 'Medium',
        productionTips: Array.isArray(script.metadata?.productionTips)
          ? script.metadata.productionTips
          : [],
      },
    };
  }
}

/** Narration so'zlarini sanash */
function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** ~156 so'z/daqiqa (2.6 so'z/sekund) bo'yicha davomiylikni baholash */
function estimateSeconds(text: string): number {
  return Math.max(1, Math.round(countWords(text) / 2.6));
}

function formatDurationLabel(totalSeconds: number): string {
  if (!totalSeconds) return '10-15 minutes';
  const minutes = Math.round(totalSeconds / 60);
  return `${minutes} minutes`;
}