import { GeminiClient } from '../ai/gemini.client.js';
import { ScriptPromptBuilder, sectionDirective, qualityRepairDirective } from './prompts/script.prompt.js';
import { isAnimationNiche } from '../research/niche-label.js';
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
    logger.info('Starting script generation', { title: request.idea.title });

    try {
      const systemPrompt = this.promptBuilder.buildSystemPrompt();
      const userPrompt = this.promptBuilder.buildUserPrompt(
        request.idea, request.research, request.analysis,
        request.durationMinutes, request.language
      ) + sectionDirective(request.section) + qualityRepairDirective(request.qualityRepair);

      const response = await this.geminiClient.generate(
        systemPrompt, userPrompt,
        { temperature: 0.7, maxOutputTokens: 4096, topP: 0.9, timeoutMs: 55000 }
      );

      const wpm = isAnimationNiche(request.research.niche) ? 120 : 156;
      let validatedScript: Script;
      
      try {
        const parsed = this.geminiClient.parseJSON<{ script: Script }>(response);
        if (!parsed.script) throw new Error('No script');
        validatedScript = this.prepareScript(parsed.script, wpm);
      } catch {
        validatedScript = this.createFallbackScript(request, wpm);
      }

      return { script: validatedScript };
    } catch (error) {
      logger.error('Script generation failed, using fallback', { error });
      const wpm = isAnimationNiche(request.research.niche) ? 120 : 156;
      return { script: this.createFallbackScript(request, wpm) };
    }
  }

  private createFallbackScript(request: ScriptRequest, wpm: number): Script {
    const idea = request.idea;
    const duration = request.durationMinutes || 5;
    const targetWords = Math.round(duration * 140);
    const title = idea.title;
    
    const hook = idea.hook || `What if everything you knew about ${title} was wrong?`
    
    const baseParagraphs = [
      `${hook} In the next few minutes, we will explore a story that changed history.`,
      `The beginning was simple. No one expected what would happen next.`,
      `A single decision set everything in motion. The consequences would last for decades.`,
      `What followed was a chain of events that reshaped the world.`,
      `The key turning point came when the situation seemed impossible.`,
      `Against all odds, a solution emerged from an unexpected place.`,
      `The impact of these events can still be seen today.`,
      `This is why ${title} remains one of the most important stories ever told.`,
    ];
    
    const wordsPerPart = Math.ceil(targetWords / baseParagraphs.length);
    const expandedParts = baseParagraphs.map(p => {
      if (countWords(p) >= wordsPerPart * 0.8) return p;
      return p + ` The details of this moment reveal a deeper truth about human nature and the choices we make when facing the unknown.`;
    });

    const parts: ScriptPart[] = expandedParts.map((audio, i) => ({
      part: i + 1,
      timecode: `${formatTime(Math.floor(i * duration * 60 / expandedParts.length))} - ${formatTime(Math.floor((i + 1) * duration * 60 / expandedParts.length))}`,
      type: i === 0 ? 'intro' : i === expandedParts.length - 1 ? 'outro' : 'chapter',
      content: audio.slice(0, 150),
      visual: `Historical scene related to ${title}`,
      audio,
      tone: 'documentary',
      durationSeconds: Math.round(duration * 60 / expandedParts.length),
    }));

    return {
      title,
      hook,
      structure: parts,
      metadata: {
        totalDuration: `${duration}:00`,
        wordCount: parts.reduce((s, p) => s + countWords(p.audio), 0),
        estimatedWordsPerMinute: wpm,
        tone: 'documentary',
        difficulty: 'Easy',
        productionTips: [],
      },
    };
  }

  prepareScript(raw: unknown, wpm = 156): Script {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid script');
    const script = raw as Record<string, any>;
    if (typeof script.title !== 'string' || !script.title.trim()) throw new Error('Missing title');
    if (!Array.isArray(script.structure) || script.structure.length === 0) throw new Error('Missing structure');
    
    const validParts: ScriptPart[] = [];
    let elapsed = 0;
    for (const part of script.structure) {
      if (!part?.audio?.trim()) continue;
      const narration = part.audio.trim();
      const seconds = estimateSeconds(narration, wpm);
      validParts.push({
        part: validParts.length + 1,
        timecode: `${formatTime(elapsed)} - ${formatTime(elapsed + seconds)}`,
        type: part.type || `part_${validParts.length + 1}`,
        content: part.content || '',
        visual: part.visual || '',
        audio: narration,
        tone: part.tone || 'documentary',
        durationSeconds: seconds,
      });
      elapsed += seconds;
    }
    if (!validParts.length) throw new Error('No narration');
    
    return {
      title: script.title.trim().slice(0, 300),
      hook: script.hook || validParts[0].audio.slice(0, 200),
      structure: validParts,
      metadata: {
        totalDuration: formatTime(elapsed),
        wordCount: validParts.reduce((s, p) => s + countWords(p.audio), 0),
        estimatedWordsPerMinute: wpm,
        tone: 'documentary',
        difficulty: 'Medium',
        productionTips: [],
      },
    };
  }
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function estimateSeconds(text: string, wpm = 156): number {
  return Math.max(1, Math.round(countWords(text) / (wpm / 60)));
}

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}
