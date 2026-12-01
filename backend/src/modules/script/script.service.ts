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
          retryRateLimit: false,
          pollinationsPrompt: {
            systemPrompt: 'You are a YouTube scriptwriter. Return only valid complete JSON.',
            userPrompt: this.promptBuilder.buildFreePrompt(request.idea, request.research, request.analysis),
            maxOutputTokens: 1400,
          },
        }
      );

      if (!response || !response.script) {
        throw new Error('Failed to generate script');
      }

      const validatedScript = this.prepareScript(response.script);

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

  prepareScript(raw: unknown): Script {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid script: missing script');
    const script = raw as Record<string, any>;
    if (typeof script.title !== 'string' || !script.title.trim()) throw new Error('Invalid script: missing title');
    if (!Array.isArray(script.structure) || script.structure.length === 0) throw new Error('Invalid script: missing structure');
    const validParts: ScriptPart[] = [];
    let elapsed = 0;
    for (const part of script.structure.slice(0, 30)) {
      if (!part || typeof part !== 'object' || typeof part.audio !== 'string' || !part.audio.trim()) continue;
      const narration = part.audio.trim().slice(0, 10000);
      const seconds = estimateSeconds(narration);
      const timecode = `${formatTime(elapsed)} - ${formatTime(elapsed + seconds)}`;
      elapsed += seconds;
      validParts.push({
        part: validParts.length + 1, timecode,
        type: typeof part.type === 'string' ? part.type.slice(0, 80) : `chapter_${validParts.length + 1}`,
        content: typeof part.content === 'string' ? part.content.slice(0, 2000) : '',
        visual: typeof part.visual === 'string' ? part.visual.slice(0, 2000) : '',
        audio: narration, tone: typeof part.tone === 'string' ? part.tone.slice(0, 100) : '',
        durationSeconds: seconds,
      });
    }
    if (!validParts.length) throw new Error('Invalid script: no narration');
    const narrationWords = validParts.reduce((sum, part) => sum + countWords(part.audio), 0);
    const meta = script.metadata && typeof script.metadata === 'object' ? script.metadata : {};
    const difficulty = ['Easy', 'Medium', 'Hard'].includes(meta.difficulty) ? meta.difficulty : 'Medium';
    return {
      title: script.title.trim().slice(0, 300),
      hook: typeof script.hook === 'string' ? script.hook.slice(0, 1000) : '',
      structure: validParts,
      metadata: {
        totalDuration: `${formatTime(elapsed)} (taxminiy)`, wordCount: narrationWords,
        estimatedWordsPerMinute: 156,
        tone: typeof meta.tone === 'string' ? meta.tone.slice(0, 100) : '', difficulty,
        productionTips: Array.isArray(meta.productionTips) ? meta.productionTips.filter((v: unknown) => typeof v === 'string').slice(0, 10) : [],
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

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
