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
        request.idea,
        request.research,
        request.analysis,
        request.durationMinutes,
        request.language
      ) + sectionDirective(request.section) + qualityRepairDirective(request.qualityRepair);

      const response = await this.geminiClient.generate(
        systemPrompt,
        userPrompt,
        { temperature: 0.7, maxOutputTokens: 4096, topP: 0.9, timeoutMs: 55000 }
      );

      let validatedScript: Script;
      const wpm = isAnimationNiche(request.research.niche) ? 120 : 156;
      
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
    const title = idea.title;
    
    const hook = idea.hook || `What if everything you knew about ${title} was wrong?`
    const intro = `${hook} In the next few minutes, we're going to uncover something most people never hear about. And by the end, you'll understand why this changes everything.`
    const main = `Here's what actually happened. ${idea.summary || title} isn't what it seems on the surface. The real story starts with a single moment that nobody expected. What followed was a chain of events that would reshape everything. The details matter here. Every piece fits together in a way that makes sense only when you see the full picture. And the most surprising part? It was hiding in plain sight the whole time.`
    const end = `So now you know. ${title} is more than just a story — it's a reminder that things aren't always what they appear to be. If this made you think differently, drop a comment below. And if you want more videos like this, subscribe.`

    const parts: ScriptPart[] = [
      { part: 1, timecode: '0:00 - 0:25', type: 'intro', content: 'Hook and promise', visual: `Dramatic opening about ${title}`, audio: intro, tone: 'mysterious', durationSeconds: 25 },
      { part: 2, timecode: '0:25 - ' + formatTime(duration * 60 - 20), type: 'main', content: 'Main story', visual: `Key scene from ${title}`, audio: main, tone: 'engaging', durationSeconds: duration * 60 - 45 },
      { part: 3, timecode: formatTime(duration * 60 - 20) + ' - ' + formatTime(duration * 60), type: 'outro', content: 'Conclusion', visual: 'Closing shot', audio: end, tone: 'reflective', durationSeconds: 20 },
    ];

    return {
      title,
      hook,
      structure: parts,
      metadata: { totalDuration: `${duration}:00`, wordCount: countWords(intro + main + end), estimatedWordsPerMinute: wpm, tone: 'engaging', difficulty: 'Easy', productionTips: ['Fast cuts', 'Background music', 'Text overlays'] },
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
        tone: part.tone || 'engaging',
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
        tone: script.metadata?.tone || 'engaging',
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
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
