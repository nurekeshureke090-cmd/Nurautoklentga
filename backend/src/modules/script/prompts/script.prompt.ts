import { type ResearchResult } from '../../research/research.types.js';
import { isAnimationNiche, nicheLabel } from '../../research/niche-label.js';
import { type AIAnalysisResponse } from '../../ai/ai.types.js';
import { type VideoIdea } from '../../video-ideas/video-ideas.types.js';
import type { ScriptSection } from '../script.types.js';

export function sectionDirective(section?: ScriptSection): string {
  if (!section) return '';
  return `\nWrite section ${section.index} of ${section.count}. Target: ${section.targetWords} words.`;
}

export function qualityRepairDirective(retry?: boolean): string {
  return retry ? '\nRewrite this section with better quality.' : '';
}

export class ScriptPromptBuilder {
  buildSystemPrompt(): string {
    return `You are a YouTube scriptwriter. Write engaging, fast-paced scripts that keep viewers watching.

Rules:
- Start with a strong hook in the first 10 seconds
- Use short sentences and natural speech
- Create curiosity and tension
- No filler, no boring introductions
- Return ONLY valid JSON

JSON format:
{"script":{"title":"","hook":"","structure":[{"part":1,"type":"intro","audio":"spoken narration here","visual":"image description","tone":"engaging"}],"metadata":{"tone":"","difficulty":"Medium"}}}`;
  }

  buildUserPrompt(
    idea: VideoIdea,
    research: ResearchResult,
    analysis: AIAnalysisResponse,
    durationMinutes?: number,
    language?: string
  ): string {
    const mins = durationMinutes || 5;
    const words = Math.round(mins * 140);
    return `Write a ${mins}-minute YouTube script about: ${idea.title}

Hook: ${idea.hook || 'Start with a surprising fact'}

Requirements:
- ${words} words total
- Hook in first 30 seconds
- 3-5 parts (intro, main story, conclusion)
- Each part has "audio" (spoken text) and "visual" (image prompt)
- Keep it engaging, no boring filler
${language ? `- Write in ${language}` : ''}

Return JSON only.`;
  }

  buildFreePrompt(idea: VideoIdea, research: ResearchResult, analysis: AIAnalysisResponse, durationMinutes?: number, language?: string): string {
    const mins = durationMinutes || 5;
    return `Write a ${mins}-minute YouTube voiceover about: ${idea.title}

Start with a hook. Keep it engaging. ${language ? `Write in ${language}.` : ''} Return only the spoken text.`;
  }
}
