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
          maxOutputTokens: 4096,
          topP: 0.9,
          timeoutMs: 55000,
        }
      );

      let validatedScript: Script;
      const wpm = isAnimationNiche(request.research.niche) ? 120 : 156;
      
      try {
        const parsed = this.geminiClient.parseJSON<{ script: Script }>(response);
        if (!parsed.script) throw new Error('No script in response');
        validatedScript = this.prepareScript(parsed.script, wpm);
      } catch (parseError) {
        logger.warn('JSON parse failed, using fallback script', { error: parseError });
        validatedScript = this.createFallbackScript(request, wpm);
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
      
      const wpm = isAnimationNiche(request.research.niche) ? 120 : 156;
      const fallback = this.createFallbackScript(request, wpm);
      return { script: fallback };
    }
  }

  private createFallbackScript(request: ScriptRequest, wpm: number): Script {
    const idea = request.idea;
    const duration = request.durationMinutes || 5;
    const wordsNeeded = Math.round(duration * wpm);
    
    const hook = idea.hook || `Today we're exploring ${idea.title}.`;
    const body = `This is a fascinating topic that has captured the attention of many. ${idea.description || idea.title} offers unique insights into our world. Let me walk you through the key points that make this story so compelling. We'll examine the historical context, the main events, and why this matters today. The story begins with a simple observation that leads to profound discoveries. As we dig deeper, we uncover layers of meaning that connect past to present. Each detail adds to our understanding of this remarkable subject. The implications extend far beyond what we initially see. By the end, you'll have a clearer picture of why this topic continues to resonate with audiences worldwide.`;
    
    const parts: ScriptPart[] = [
      {
        part: 1,
        timecode: '0:00 - 0:30',
        type: 'intro',
        content: hook,
        visual: `Opening scene about ${idea.title}`,
        audio: hook,
        tone: 'engaging',
        durationSeconds: 30,
      },
      {
        part: 2,
        timecode: '0:30 - ' + formatTime(duration * 60 - 30),
        type: 'main',
        content: body,
        visual: `Main content about ${idea.title}`,
        audio: body,
        tone: 'informative',
        durationSeconds: duration * 60 - 30,
      },
      {
        part: 3,
        timecode: formatTime(duration * 60 - 30) + ' - ' + formatTime(duration * 60),
        type: 'conclusion',
        content: `Thank you for watching. If you enjoyed this video about ${idea.title}, please like and subscribe.`,
        visual: 'Closing scene with call to action',
        audio: `Thank you for watching. If you enjoyed this video about ${idea.title}, please like and subscribe.`,
        tone: 'friendly',
        durationSeconds: 30,
      },
    ];

    return {
      title: idea.title,
      hook,
      structure: parts,
      metadata: {
        totalDuration: `${duration}:00 (taxminiy)`,
        wordCount: countWords(hook + body),
        estimatedWordsPerMinute: wpm,
        tone: 'engaging',
        difficulty: 'Easy',
        productionTips: ['Use engaging visuals', 'Add background music', 'Include captions'],
      },
    };
  }

  prepareScript(raw: unknown, wpm = 156): Script {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid script: missing script');
    const script = raw as Record<string, any>;
    if (typeof script.title !== 'string' || !script.title.trim()) throw new Error('Invalid script: missing title');
    if (!Array.isArray(script.structure) || script.structure.length === 0) throw new Error('Invalid script: missing structure');
    if (script.structure.length > 30) throw new Error('Ssenariy qismlari juda ko\u2018p; matn kesilmadi.');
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

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function estimateSeconds(text: string, wpm = 156): number {
  return Math.max(1, Math.round(countWords(text) / (wpm / 60)));
}

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
