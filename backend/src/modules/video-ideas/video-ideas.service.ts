import { nicheLabel } from '../research/niche-label.js';
import { GeminiClient } from '../ai/gemini.client.js';
import { type VideoIdeaRequest, type VideoIdea, type VideoIdeaResponse } from './video-ideas.types.js';
import { logger } from '../../utils/logger.js';

export class VideoIdeaService {
  private geminiClient: GeminiClient;

  constructor(geminiClient: GeminiClient) {
    this.geminiClient = geminiClient;
  }

  async generateIdeas(request: VideoIdeaRequest, audienceTags: string[] = []): Promise<VideoIdeaResponse> {
    const niche = nicheLabel(request.research.niche);
    logger.info('Starting video idea generation', { niche });

    try {
      const systemPrompt = 'Return only valid JSON. No markdown.';
      const response = await this.geminiClient.generateJSON<{ ideas: VideoIdea[] }>(
        systemPrompt, this.buildPrompt(request, audienceTags),
        { temperature: 0.7, maxOutputTokens: 600 }
      );

      if (Array.isArray(response?.ideas) && response.ideas.length > 0) {
        return { ideas: response.ideas.slice(0, 3), topIdeas: response.ideas.slice(0, 1) };
      }
    } catch (error) {
      logger.warn('Idea generation failed, using fallback', { error: error instanceof Error ? error.message : 'unknown' });
    }

    return this.fallbackIdea(request);
  }

  private buildPrompt(request: VideoIdeaRequest, audienceTags: string[] = []): string {
    const videos = request.research.videos.slice(0, 8).map(v => '- ' + v.title.slice(0, 60)).join('\n');
    const direction = audienceTags.length ? 'Audience click-through direction, matched by tags topics and descriptions not titles: ' + audienceTags.slice(0, 8).join(', ') : '';
    return [
      'Niche: ' + nicheLabel(request.research.niche),
      direction,
      'Videos:',
      videos,
      'Return JSON with 1 idea that follows the audience direction when it is present:',
      '{"ideas":[{"title":"","summary":"","hook":""}]}'
    ].filter(Boolean).join('\n');
  }

  private fallbackIdea(request: VideoIdeaRequest): VideoIdeaResponse {
    const niche = nicheLabel(request.research.niche);
    const top = request.research.videos[0];
    const title = top ? top.title.slice(0, 60) : niche + ' haqida video';
    const idea: VideoIdea = {
      id: 1,
      title,
      summary: niche + ' nishasidagi trend asosida video.',
      hook: 'Bu video nima uchun qiziqarli?',
      whyItWillWork: 'Trend asosida.',
      targetEmotion: 'Qiziqish',
      viralScore: 60,
      estimatedCTR: '5%',
      estimatedRetention: '40%',
      competition: 'Medium',
      difficulty: 'Medium',
      estimatedDuration: '15 daqiqa',
      thumbnailConcept: 'Yorqin rasm',
      thumbnailText: 'Tarix',
      searchKeywords: [niche],
      targetAudience: 'Umumiy',
      seriesPotential: 5,
      contentGapUsed: '',
      risks: [],
      nextPossibleVideos: [],
      inspiredByVideos: [1],
    };
    return { ideas: [idea], topIdeas: [idea] };
  }
}
