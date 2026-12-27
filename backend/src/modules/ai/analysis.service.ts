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

    logger.info('Starting AI analysis for niche:', {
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
        maxOutputTokens: 3072,
        topP: 0.9,
        ...(visualInputs.length ? { images: visualInputs.map(item => ({ mimeType: item.mimeType, data: item.data })) } : {}),
        retryRateLimit: false,
        pollinationsPrompt: {
          systemPrompt: 'Analyze YouTube research evidence carefully. Return only complete JSON.',
          userPrompt: this.buildFreePrompt(research),
          maxOutputTokens: 1100,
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

    logger.info('AI analysis completed:', {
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
    const samples = (research.visualSamples ?? []).slice(0, 3);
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
    const videos = research.videos.slice(0, 40).map(v =>
      '- ' + v.title.slice(0, 100) + ' (' + v.viewCount + ' views; ' + v.channelTitle + ')'
    ).join('\n');
    const transcripts = (research.videoTranscripts ?? []).slice(0, 3).map(t =>
      'Video: ' + (t.title || t.videoId) + '\n' + (t.text || '').slice(0, 800)
    ).join('\n\n');
    return [
      'Analyze this YouTube research for the niche: ' + nicheLabel(research.niche),
      'Focus on sub-niche patterns, hooks, and content gaps specific to this niche.',
      'Videos (top 40):',
      videos,
      'Captions (up to 3):',
      transcripts || 'None.',
      'Return concise valid JSON only: {"marketSummary":"","successfulPatterns":[""],"avoidPatterns":[""],"contentGaps":[""],"recommendedDirection":"","audienceProfile":"","confidence":0}'
    ].join('\n\n');
  }

  private buildSystemPrompt(): string {
    return `You are a Senior YouTube Content Strategist specializing in niche and sub-niche analysis.

Analyze the supplied data strictly within the given niche. Identify:
- Successful patterns and hooks in this specific niche
- Content gaps and underserved sub-topics
- What to avoid
- Strategic direction for a new channel in this niche

Return ONLY valid JSON:
{
  "marketSummary": "Brief niche-focused market summary",
  "successfulPatterns": ["Pattern 1", "Pattern 2"],
  "avoidPatterns": ["Pattern 1", "Pattern 2"],
  "contentGaps": ["Gap 1", "Gap 2"],
  "recommendedDirection": "Clear strategic recommendation for this niche",
  "audienceProfile": "Audience description",
  "confidence": 85
}

Be specific to the niche. Do not invent private metrics. Answer in Uzbek.`;
  }

  private buildUserPrompt(research: ResearchResult, visualLabels: string[] = [], visualInputsAvailable = false): string {
    const topVideos = research.videos.slice(0, 40).map(v =>
      '- "' + v.title.slice(0, 100) + '" (' + v.viewCount + ' views; ' + v.channelTitle + ')'
    ).join('\n');
    const transcripts = (research.videoTranscripts ?? []).slice(0, 3).map(t =>
      'Video: ' + (t.title || t.videoId) + '\n' + (t.text || '').slice(0, 1200)
    ).join('\n\n');
    const competitorSummary = research.competitors.slice(0, 8).map(channel =>
      channel.channelName + ': avg ' + channel.averageViews + ' views (' + channel.totalVideos + ' videos)'
    ).join('\n');
    const keywords = research.keywords.slice(0, 10).map(k =>
      '"' + k.keyword + '" (' + k.percentage + '%)'
    ).join(', ');
    const nicheName = nicheLabel(research.niche);

    return [
      'NICHE / SUB-NICHE: ' + nicheName,
      'LANGUAGE: ' + research.language,
      'SAMPLE SIZE: ' + research.videoCount + ' videos from ' + research.competitors.length + ' channels',
      'AVERAGE VIEWS: ' + research.averageViews.toLocaleString(),
      'TOP KEYWORDS: ' + keywords,
      '',
      'COMPETITOR CHANNELS:',
      competitorSummary,
      '',
      'TOP VIDEOS (most relevant 40):',
      topVideos,
      '',
      'CAPTIONS (up to 3 representative videos):',
      transcripts || 'No captions available.',
      '',
      visualInputsAvailable ? 'THUMBNAIL SAMPLES ATTACHED: ' + visualLabels.join(', ') : 'No thumbnail images attached.',
      '',
      'Analyze specifically for the "' + nicheName + '" niche. Focus on sub-niche opportunities, successful hooks, and content gaps within this niche. Return only the JSON structure requested.'
    ].join('\n');
  }
}
