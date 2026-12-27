import { nicheLabel } from '../research/niche-label.js';
import { GeminiClient } from './gemini.client.js';
import { type ResearchResult } from '../research/research.types.js';
import { type AIAnalysisResponse, type AnalysisMetrics } from './ai.types.js';
import { logger } from '../../utils/logger.js';

export class AnalysisService {
  private geminiClient: GeminiClient;

  constructor(geminiClient: GeminiClient) {
    this.geminiClient = geminiClient;
  }

  async analyzeResearch(research: ResearchResult): Promise<{
    analysis: AIAnalysisResponse;
    metrics: AnalysisMetrics;
  }> {
    const startTime = Date.now();
    const nicheName = nicheLabel(research.niche);

    logger.info('Starting AI trend analysis', { niche: nicheName, videoCount: research.videoCount });

    const systemPrompt = 'Return only valid JSON. No markdown, no extra text.';
    const userPrompt = this.buildUserPrompt(research);

    let analysis: AIAnalysisResponse;
    try {
      const response = await this.geminiClient.generateJSON<AIAnalysisResponse>(
        systemPrompt,
        userPrompt,
        { temperature: 0.3, maxOutputTokens: 800, topP: 0.9 }
      );
      analysis = response as AIAnalysisResponse;
    } catch {
      analysis = {
        trendSummary: nicheName + ' nishasida videolar tahlil qilindi.',
        trendingTopics: ['Tarixiy mavzular', 'Qisqa hujjatli film'],
        emergingPatterns: ['20 daqiqalik format'],
        recommendedDirection: 'Mavjud trendlar asosida video yarating.',
        confidence: 50,
      };
    }

    const responseTime = Date.now() - startTime;
    const metrics: AnalysisMetrics = {
      promptTokens: 0,
      responseTokens: 0,
      totalTokens: 0,
      responseTime,
      model: 'requesty',
    };

    logger.info('AI trend analysis completed', { niche: nicheName, responseTime });

    return { analysis, metrics };
  }

  validateResearch(research: any): boolean {
    return !!(research && research.niche && research.videos);
  }

  private buildUserPrompt(research: ResearchResult): string {
    const videos = research.videos.slice(0, 15).map(v => '- ' + v.title.slice(0, 70)).join('\n');
    return [
      'Niche: ' + nicheLabel(research.niche),
      'Videos:',
      videos,
      'Return JSON:',
      '{"trendSummary":"","trendingTopics":[""],"emergingPatterns":[""],"recommendedDirection":"","confidence":70}'
    ].join('\n');
  }
}
