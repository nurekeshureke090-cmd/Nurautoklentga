import { GeminiClient } from '../ai/gemini.client.js';
import { VideoIdeaPromptBuilder } from './prompts/video-idea.prompt.js';
import { VideoIdeaScorer } from './video-idea.scorer.js';
import { 
  type VideoIdeaRequest,
  type VideoIdea,
  type VideoIdeaResponse,
  type ScoredIdea
} from './video-ideas.types.js';
import { logger } from '../../utils/logger.js';

export class VideoIdeaService {
  private geminiClient: GeminiClient;
  private promptBuilder: VideoIdeaPromptBuilder;
  private scorer: VideoIdeaScorer;

  constructor(geminiClient: GeminiClient) {
    this.geminiClient = geminiClient;
    this.promptBuilder = new VideoIdeaPromptBuilder();
    this.scorer = new VideoIdeaScorer();
  }

  async generateIdeas(request: VideoIdeaRequest): Promise<VideoIdeaResponse> {
    const startTime = Date.now();

    logger.info('Starting video idea generation', {
      niche: request.research.niche,
      videoCount: request.research.videoCount,
    });

    try {
      const systemPrompt = this.promptBuilder.buildSystemPrompt();
      const userPrompt = this.promptBuilder.buildUserPrompt(
        request.research,
        request.analysis
      );

      // 🔥 Prompt ni logga chiqaramiz
      logger.info('System Prompt length:', { length: systemPrompt.length });
      logger.info('User Prompt length:', { length: userPrompt.length });

      let response: { ideas: VideoIdea[] } | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await this.geminiClient.generateJSON<{ ideas: VideoIdea[] }>(
            systemPrompt, userPrompt,
            { temperature: 0.7, maxOutputTokens: 4096, topP: 0.9, retryRateLimit: false },
          );
          break;
        } catch (error) {
          // Retry malformed JSON once, but preserve provider/quota/network errors.
          if (attempt === 0 && error instanceof Error && /parse.*json/i.test(error.message)) continue;
          throw error;
        }
      }

      if (!Array.isArray(response?.ideas) || response.ideas.length === 0) {
        throw new Error('No ideas generated');
      }

      logger.info(`Received ${response.ideas.length} ideas from Gemini`);

      const validatedIdeas = this.validateIdeas(response.ideas);
      
      logger.info(`Validated ${validatedIdeas.length} ideas`);

      if (validatedIdeas.length === 0) {
        throw new Error('No valid ideas generated');
      }
      
      const scoredIdeas = this.scorer.scoreIdeas(
        validatedIdeas,
        request.research,
        request.analysis
      );

      const topIdeas = this.selectTopIdeas(scoredIdeas);

      const executionTime = Date.now() - startTime;

      logger.info('Video ideas generated successfully', {
        niche: request.research.niche,
        totalIdeas: validatedIdeas.length,
        topScore: topIdeas[0]?.score || 0,
        executionTime,
      });

      return {
        ideas: validatedIdeas,
        topIdeas,
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      logger.error('Failed to generate video ideas', {
        niche: request.research.niche,
        error: error instanceof Error ? error.message : 'Unknown error',
        executionTime,
      });
      throw error;
    }
  }

  private validateIdeas(ideas: unknown[]): VideoIdea[] {
    const text = (v: unknown, limit = 1000) => typeof v === 'string' ? v.trim().slice(0, limit) : '';
    const list = (v: unknown) => Array.isArray(v) ? v.filter((item): item is string => typeof item === 'string').map(item => item.slice(0, 300)).slice(0, 15) : [];
    const percentage = (v: unknown) => typeof v === 'string' && /^\s*\d+(?:\.\d+)?\s*%\s*$/.test(v) ? v.trim() : '—';
    const number = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0;
    const result: VideoIdea[] = [];
    for (const item of ideas.slice(0, 10)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const idea = item as Record<string, unknown>;
      const title = text(idea.title, 200);
      if (!title) continue;
      const competition = ['Low', 'Medium', 'High'].includes(String(idea.competition)) ? idea.competition as VideoIdea['competition'] : 'Medium';
      const difficulty = ['Easy', 'Medium', 'Hard'].includes(String(idea.difficulty)) ? idea.difficulty as VideoIdea['difficulty'] : 'Medium';
      result.push({
        id: result.length + 1, title,
        hook: text(idea.hook), summary: text(idea.summary), whyItWillWork: text(idea.whyItWillWork), targetEmotion: text(idea.targetEmotion),
        viralScore: number(idea.viralScore, 100), estimatedCTR: percentage(idea.estimatedCTR), estimatedRetention: percentage(idea.estimatedRetention),
        competition, difficulty, estimatedDuration: text(idea.estimatedDuration, 100),
        thumbnailConcept: text(idea.thumbnailConcept), thumbnailText: text(idea.thumbnailText, 200),
        searchKeywords: list(idea.searchKeywords), targetAudience: text(idea.targetAudience), seriesPotential: number(idea.seriesPotential, 10),
        contentGapUsed: text(idea.contentGapUsed), risks: list(idea.risks), nextPossibleVideos: list(idea.nextPossibleVideos),
        inspiredByVideos: Array.isArray(idea.inspiredByVideos) ? idea.inspiredByVideos.filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0).slice(0, 20) : [],
        patternUsed: text(idea.patternUsed), competitorWeakness: text(idea.competitorWeakness),
      });
    }
    return result;
  }

  private selectTopIdeas(scoredIdeas: ScoredIdea[]): ScoredIdea[] {
    if (!scoredIdeas || scoredIdeas.length === 0) {
      return [];
    }
    const sorted = [...scoredIdeas].sort((a, b) => b.score - a.score);
    return sorted.slice(0, Math.min(3, sorted.length));
  }
}