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
      let retryCount = 0;
      const maxRetries = 2;

      while (retryCount < maxRetries) {
        try {
          const result = await this.geminiClient.generateJSON<{ ideas: VideoIdea[] }>(
            systemPrompt,
            userPrompt,
            {
              temperature: 0.7,
              maxOutputTokens: 8192,
              topP: 0.9,
            }
          );
          
          // 🔥 Raw javobni logga chiqaramiz
          logger.info('Raw Gemini response:', { 
            hasIdeas: !!result?.ideas,
            ideasCount: result?.ideas?.length || 0,
            firstIdea: result?.ideas?.[0] ? JSON.stringify(result.ideas[0]).substring(0, 300) : 'no ideas'
          });
          
          response = result;
          break;
        } catch (error) {
          retryCount++;
          logger.warn(`JSON parsing failed, retry ${retryCount}`, {
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          
          if (retryCount >= maxRetries) {
            throw new Error('Failed to generate valid ideas after retries');
          }
        }
      }

      if (!response || !response.ideas || response.ideas.length === 0) {
        logger.error('No ideas in response:', { response });
        throw new Error('No ideas generated');
      }

      logger.info(`Received ${response.ideas.length} ideas from Gemini`);

      const validatedIdeas = this.validateIdeas(response.ideas);
      
      logger.info(`Validated ${validatedIdeas.length} ideas`);

      if (validatedIdeas.length === 0) {
        logger.warn('No ideas passed validation, returning empty array');
        return {
          ideas: [],
          topIdeas: [],
        };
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

  private validateIdeas(ideas: any[]): VideoIdea[] {
    const validIdeas: VideoIdea[] = [];

    if (!Array.isArray(ideas)) {
      logger.warn('ideas is not an array:', typeof ideas);
      return validIdeas;
    }

    logger.info(`Validating ${ideas.length} ideas`);

    for (let i = 0; i < ideas.length; i++) {
      const idea = ideas[i];
      
      if (!idea || typeof idea !== 'object') {
        logger.warn(`Idea ${i + 1}: not an object`);
        continue;
      }

      // 🔥 Log each idea for debugging
      logger.info(`Idea ${i + 1} keys:`, { keys: Object.keys(idea) });

      try {
        // 🔥 Required fields
        if (!idea.title || typeof idea.title !== 'string') {
          logger.warn(`Idea ${i + 1}: missing title`);
          continue;
        }
        if (!idea.hook || typeof idea.hook !== 'string') {
          logger.warn(`Idea ${i + 1}: missing hook`);
          continue;
        }
        if (!idea.summary || typeof idea.summary !== 'string') {
          logger.warn(`Idea ${i + 1}: missing summary`);
          continue;
        }
        if (!idea.whyItWillWork || typeof idea.whyItWillWork !== 'string') {
          logger.warn(`Idea ${i + 1}: missing whyItWillWork`);
          continue;
        }
        if (!idea.targetEmotion || typeof idea.targetEmotion !== 'string') {
          logger.warn(`Idea ${i + 1}: missing targetEmotion`);
          continue;
        }
        
        // 🔥 Number validations
        if (typeof idea.viralScore !== 'number' || idea.viralScore < 0 || idea.viralScore > 100) {
          logger.warn(`Idea ${i + 1}: invalid viralScore, setting default`);
          idea.viralScore = 7;
        }
        if (typeof idea.seriesPotential !== 'number' || idea.seriesPotential < 1 || idea.seriesPotential > 10) {
          logger.warn(`Idea ${i + 1}: invalid seriesPotential, setting default`);
          idea.seriesPotential = 5;
        }
        
        // 🔥 Optional fields with defaults
        if (!Array.isArray(idea.inspiredByVideos)) {
          idea.inspiredByVideos = [];
        }
        if (!Array.isArray(idea.searchKeywords)) {
          idea.searchKeywords = ['horror', 'scary'];
        }
        if (!Array.isArray(idea.risks)) {
          idea.risks = [];
        }
        if (!Array.isArray(idea.nextPossibleVideos)) {
          idea.nextPossibleVideos = [];
        }
        if (!idea.patternUsed || typeof idea.patternUsed !== 'string') {
          idea.patternUsed = 'Generic';
        }
        if (!idea.competitorWeakness || typeof idea.competitorWeakness !== 'string') {
          idea.competitorWeakness = 'Generic';
        }
        
        // 🔥 CTR va Retention validation
        if (idea.estimatedCTR && !idea.estimatedCTR.includes('%')) {
          idea.estimatedCTR = '7.5%';
        }
        if (idea.estimatedRetention && !idea.estimatedRetention.includes('%')) {
          idea.estimatedRetention = '65%';
        }
        
        // 🔥 Enum validations
        const validCompetition = ['Low', 'Medium', 'High'];
        if (idea.competition && !validCompetition.includes(idea.competition)) {
          idea.competition = 'Medium';
        }
        
        const validDifficulty = ['Easy', 'Medium', 'Hard'];
        if (idea.difficulty && !validDifficulty.includes(idea.difficulty)) {
          idea.difficulty = 'Medium';
        }

        validIdeas.push({
          id: validIdeas.length + 1,
          title: idea.title,
          hook: idea.hook,
          summary: idea.summary,
          whyItWillWork: idea.whyItWillWork,
          targetEmotion: idea.targetEmotion,
          viralScore: idea.viralScore,
          estimatedCTR: idea.estimatedCTR || '7.5%',
          estimatedRetention: idea.estimatedRetention || '65%',
          competition: idea.competition || 'Medium',
          difficulty: idea.difficulty || 'Medium',
          estimatedDuration: idea.estimatedDuration || '10-15 minutes',
          thumbnailConcept: idea.thumbnailConcept || '',
          thumbnailText: idea.thumbnailText || '',
          searchKeywords: idea.searchKeywords,
          targetAudience: idea.targetAudience || '18-35 horror fans',
          seriesPotential: idea.seriesPotential,
          contentGapUsed: idea.contentGapUsed || '',
          risks: idea.risks,
          nextPossibleVideos: idea.nextPossibleVideos,
          inspiredByVideos: idea.inspiredByVideos,
          patternUsed: idea.patternUsed,
          competitorWeakness: idea.competitorWeakness,
        });
      } catch (error) {
        logger.warn(`Error validating idea ${i + 1}:`, {
          error: error instanceof Error ? error.message : 'Unknown error',
          idea: idea.title,
        });
        continue;
      }
    }

    logger.info(`Validation complete: ${validIdeas.length} valid ideas out of ${ideas.length}`);
    return validIdeas;
  }

  private selectTopIdeas(scoredIdeas: ScoredIdea[]): ScoredIdea[] {
    if (!scoredIdeas || scoredIdeas.length === 0) {
      return [];
    }
    const sorted = [...scoredIdeas].sort((a, b) => b.score - a.score);
    return sorted.slice(0, Math.min(3, sorted.length));
  }
}