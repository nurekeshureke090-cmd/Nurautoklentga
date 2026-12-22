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

    logger.info('Starting script generation', {
      title: request.idea.title,
    });

    try {
      const systemPrompt = this.promptBuilder.buildSystemPrompt();
      const userPrompt = this.promptBuilder.buildUserPrompt(
        request.idea,
        request.research,
        request.analysis,
        request.durationMinutes,
        request.language
      ) + sectionDirective(request.section) + qualityRepairDirective(request.qualityRepair);

      const response = await this.geminiClient.generate(
        systemPrompt,
        userPrompt,
        {
          temperature: 0.7,
          // 12-16 qismli, 10-15 daqiqalik skript ~4000+ so'z bo'ladi — 8192 token kam
          maxOutputTokens: 32768,
          topP: 0.9,
          retryRateLimit: false,
          pollinationsPrompt: {
            systemPrompt: 'You are a YouTube scriptwriter. Return only spoken narration in plain text.',
            userPrompt: this.promptBuilder.buildFreePrompt(request.idea, request.research, request.analysis, request.durationMinutes, request.language) + sectionDirective(request.section) + qualityRepairDirective(request.qualityRepair),
            maxOutputTokens: request.section ? Math.min(6000, Math.max(900, request.section.targetWords * 3 + 200)) : request.durationMinutes ? Math.min(6000, Math.max(900, Math.ceil(request.durationMinutes * 300 + 200))) : 900,
            plainText: true,
          },
        }
      );

      let validatedScript: Script;
      const wpm = isAnimationNiche(request.research.niche) ? 120 : 156;
      if (response.provider === 'pollinations') {
        validatedScript = this.prepareNarration(request.idea, response.text, wpm);
      } else {
        const parsed = this.geminiClient.parseJSON<{ script: Script }>(response);
        if ((parsed as { insufficientEvidence?: boolean }).insufficientEvidence) throw new Error('WIKIPEDIA_INSUFFICIENT_EVIDENCE');
        if (!parsed.script) throw new Error('Failed to generate script');
        validatedScript = this.prepareScript(parsed.script, wpm);
      }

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

  prepareNarration(idea: ScriptRequest['idea'], input: unknown, wpm = 156): Script {
    if (typeof input !== 'string' || input.length > 30000) throw new Error('Invalid script: missing narration');
    const narration = input.trim();
    if (/INSUFFICIENT_WIKIPEDIA_EVIDENCE/i.test(narration)) throw new Error('WIKIPEDIA_INSUFFICIENT_EVIDENCE');
    if (countWords(narration) < 30 || /^[{[]/.test(narration) || /^(?:i(?:'|’)m sorry|i cannot|i can(?:'|’)t|as an ai)/i.test(narration)) {
      throw new Error('Invalid script: no usable narration');
    }
    const paragraphs = narration.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    // Keep every paragraph: the old slice(0, 20) silently dropped endings.
    // Group many short paragraphs and split exceptionally long blocks before
    // prepareScript's per-part size limit, without cutting ordinary words.
    const batch = Math.max(1, Math.ceil(paragraphs.length / 20));
    const parts: string[] = [];
    for (let i = 0; i < paragraphs.length; i += batch) {
      let block = paragraphs.slice(i, i + batch).join('\n\n');
      while (block.length > 9000) {
        const at = block.lastIndexOf(' ', 9000);
        const cut = at > 4500 ? at : 9000;
        parts.push(block.slice(0, cut).trim()); block = block.slice(cut).trim();
      }
      if (block) parts.push(block);
    }
    return this.prepareScript({
      title: idea.title,
      hook: typeof idea.hook === 'string' ? idea.hook : '',
      structure: parts.map((audio, index) => {
        const content = audio.split(/(?<=[.!?])\s/)[0].slice(0, 300);
        return {
          type: index === 0 ? 'intro' : index === parts.length - 1 ? 'conclusion' : `story_${index}`,
          content, visual: `Illustration inspired by this narration: ${content}`, audio, tone: '',
        };
      }),
    }, wpm);
  }

  prepareScript(raw: unknown, wpm = 156): Script {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid script: missing script');
    const script = raw as Record<string, any>;
    if (typeof script.title !== 'string' || !script.title.trim()) throw new Error('Invalid script: missing title');
    if (!Array.isArray(script.structure) || script.structure.length === 0) throw new Error('Invalid script: missing structure');
    if (script.structure.length > 30) throw new Error('Ssenariy qismlari juda ko‘p; matn kesilmadi.');
    const validParts: ScriptPart[] = [];
    let elapsed = 0;
    for (const part of script.structure) {
      if (!part || typeof part !== 'object' || typeof part.audio !== 'string' || !part.audio.trim()) continue;
      const narration = part.audio.trim();
      if (narration.length > 10000) throw new Error('Ssenariy qismi juda uzun; matn kesilmadi.');
      const seconds = estimateSeconds(narration, wpm);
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
      ...(Array.isArray(script.factCheck ?? script.fact_check) ? { factCheck: (script.factCheck ?? script.fact_check).filter((v: unknown): v is string => typeof v === 'string').map((v: string) => v.slice(0,500)).slice(0,40) } : {}),
      hook: typeof script.hook === 'string' ? script.hook.slice(0, 1000) : '',
      structure: validParts,
      metadata: {
        totalDuration: `${formatTime(elapsed)} (taxminiy)`, wordCount: narrationWords,
        estimatedWordsPerMinute: wpm,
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

/** Estimate duration from the selected niche’s nominal spoken word rate. */
function estimateSeconds(text: string, wpm = 156): number {
  return Math.max(1, Math.round(countWords(text) / (wpm / 60)));
}

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
