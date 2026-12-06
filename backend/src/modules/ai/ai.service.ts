import { nicheLabel } from '../research/niche-label.js';
import { AnalysisService } from './analysis.service.js';
import { GeminiClient, AIProviderTimeout } from './gemini.client.js';
import { GatewayError } from './experiential.client.js';
import { type ResearchResult } from '../research/research.types.js';
import { type AIAnalysisResponse, type AnalysisMetrics } from './ai.types.js';
import { logger } from '../../utils/logger.js';

export class AIService {
  private analysisService: AnalysisService;

  constructor(geminiClient: GeminiClient) {
    this.analysisService = new AnalysisService(geminiClient);
  }

  async analyzeResearch(research: ResearchResult): Promise<{
    analysis: AIAnalysisResponse;
    metrics: AnalysisMetrics;
  }> {
    try {
      return await this.analysisService.analyzeResearch(research);
    } catch (error) {
      if (error instanceof GatewayError || error instanceof AIProviderTimeout) throw error;
      logger.error('AI analysis failed:', {
        niche: nicheLabel(research.niche),
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      if (error instanceof Error) {
        throw new Error(`AI analysis failed: ${error.message}`);
      }

      throw new Error('AI analysis failed due to an unknown error');
    }
  }

  validateResearch(research: any): boolean {
    return this.analysisService.validateResearch(research);
  }
}