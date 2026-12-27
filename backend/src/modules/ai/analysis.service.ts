import { nicheLabel } from '../research/niche-label.js';
import { GeminiClient } from './gemini.client.js';
import { ExperientialClient } from './experiential.client.js';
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

    logger.info('Starting AI trend analysis for niche:', {
      niche: nicheLabel(research.niche),
      videoCount: research.videoCount,
      competitorCount: research.competitors.length,
    });

    const systemPrompt = this.buildSystemPrompt();
    const visualInputs = this.geminiClient instanceof ExperientialClient ? [] : await this.loadVisualInputs(research);
    const visualLabels = visualInputs.map((item, index) => (index + 1) + '. ' + item.channelTitle + ' — ' + item.title);
    const userPrompt = this.buildUserPrompt(research, visualLabels, visualInputs.length > 0);

    const response = await this.geminiClient.generateJSON<AIAnalysisResponse>(
      systemPrompt,
      userPrompt,
      {
        temperature: 0.3,
        maxOutputTokens: 2800,
        topP: 0.9,
        ...(visualInputs.length ? { images: visualInputs.map(item => ({ mimeType: item.mimeType, data: item.data })) } : {}),
        retryRateLimit: false,
        pollinationsPrompt: {
          systemPrompt: 'Analyze YouTube trends in the given niche. Return only complete JSON.',
          userPrompt: this.buildFreePrompt(research),
          maxOutputTokens: 1000,
        },
      }
    );

    const responseTime = Date.now() - startTime;

    const usage = (response as any)._usage || {
      promptTokens: 0,
      candidatesTokens: 0,
      totalTokens: 0,
    };

    const metrics: AnalysisMetrics = {
      promptTokens: usage.promptTokens || 0,
      responseTokens: usage.candidatesTokens || 0,
      totalTokens: usage.totalTokens || 0,
      responseTime,
      model: 'gemini-2.5-flash',
    };

    logger.info('AI trend analysis completed:', {
      niche: nicheLabel(research.niche),
      confidence: response.confidence,
      responseTime,
      totalTokens: metrics.totalTokens,
    });

    const { _usage, ...analysis } = response as any;

    return {
      analysis: analysis as AIAnalysisResponse,
      metrics,
    };
  }

  validateResearch(research: any): boolean {
    if (!research) return false;
    const requiredFields = ['niche', 'language', 'videoCount', 'averageViews', 'keywords', 'titlePatterns', 'videos'];
    for (const field of requiredFields) {
      if (!(field in research)) {
        logger.warn(`Missing required field in research: ${field}`);
        return false;
      }
    }
    return true;
  }

  private async loadVisualInputs(research: ResearchResult): Promise<Array<{
    videoId: string;
    title: string;
    channelTitle: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    data: string;
  }>> {
    const samples = (research.visualSamples ?? []).slice(0, 2);
    const loaded = await Promise.all(samples.map(async sample => {
      try {
        const url = new URL(sample.thumbnail);
        if (url.protocol !== 'https:' || !['i.ytimg.com', 'img.youtube.com'].includes(url.hostname)) return null;
        const response = await fetch(url, { signal: AbortSignal.timeout(7000), redirect: 'error' });
        if (!response.ok) return null;
        const mimeType = (response.headers.get('content-type') || '').split(';')[0]?.toLowerCase();
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return null;
        const length = Number(response.headers.get('content-length') || 0);
        if (length > 1200000) return null;
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length || bytes.length > 1200000) return null;
        return {
          videoId: sample.videoId,
          title: sample.title,
          channelTitle: sample.channelTitle,
          mimeType: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
          data: bytes.toString('base64'),
        };
      } catch {
        return null;
      }
    }));
    return loaded.filter((item): item is NonNullable<typeof item> => Boolean(item));
  }

  private buildFreePrompt(research: ResearchResult): string {
    const videos = research.videos.slice(0, 35).map(v =>
      '- ' + v.title.slice(0, 90) + ' (' + v.viewCount + ' views; ' + v.channelTitle + ')'
    ).join('\n');
    return [
      'Identify current trends in the niche: ' + nicheLabel(research.niche),
      'Look for rising topics, new hooks, and emerging patterns in recent videos.',
      'Videos:',
      videos,
      'Return JSON: {"trendSummary":"","trendingTopics":[""],"emergingPatterns":[""],"recommendedDirection":"","confidence":0}'
    ].join('\n\n');
  }

  private buildSystemPrompt(): string {
    return `You are a YouTube Trend Analyst specializing in niche monitoring.

Your task is to identify current and emerging trends within the given niche based on the supplied videos.

Focus on:
- Topics that appear frequently in recent high-view videos
- New title/hook patterns that are performing well
- Emerging sub-topics or angles
- What a new channel should make next based on these trends

Return ONLY valid JSON:
{
  "trendSummary": "Short summary of current trends in this niche",
  "trendingTopics": ["Topic 1", "Topic 2", "Topic 3"],
  "emergingPatterns": ["Pattern 1", "Pattern 2"],
  "recommendedDirection": "What to make next based on the trends",
  "confidence": 80
}

Be specific. Answer in Uzbek. Do not invent data.`;
  }

  private buildUserPrompt(research: ResearchResult, visualLabels: string[] = [], visualInputsAvailable = false): string {
    const topVideos = research.videos.slice(0, 35).map(v =>
      '- "' + v.title.slice(0, 90) + '" (' + v.viewCount + ' views; ' + v.channelTitle + ')'
    ).join('\n');
    const nicheName = nicheLabel(research.niche);

    return [
      'NICHE: ' + nicheName,
      'SAMPLE: ' + research.videoCount + ' videos from ' + research.competitors.length + ' channels',
      'AVERAGE VIEWS: ' + research.averageViews.toLocaleString(),
      '',
      'RECENT / TOP VIDEOS:',
      topVideos,
      '',
      visualInputsAvailable ? 'THUMBNAILS: ' + visualLabels.join(', ') : '',
      '',
      'Identify the current trends, rising topics, and emerging patterns specifically for the "' + nicheName + '" niche. What should a channel make next based on these trends?'
    ].join('\n');
  }
}
