import { z } from 'zod';

export interface AIAnalysisResponse {
  marketSummary: string;
  successfulPatterns: string[];
  avoidPatterns: string[];
  contentGaps: string[];
  recommendedDirection: string;
  audienceProfile: string;
  confidence: number;
  titlePatterns?: string[];
  viralKeywords?: string[];
  hookPatterns?: string[];
  videoIdeas?: string[];
  trendingTopics?: string[];
  emergingPatterns?: string[];
  trendSummary?: string;
}

export interface AnalysisMetrics {
  promptTokens: number;
  responseTokens: number;
  totalTokens: number;
  responseTime: number;
  model: string;
}

export const AIAnalysisSchema = z.object({
  research: z.object({
    niche: z.string(),
    source: z.literal('channel').optional(),
    channelName: z.string().max(200).optional(),
    channelId: z.string().max(200).optional(),
    language: z.string(),
    videoCount: z.number(),
    averageViews: z.number(),
    averageLikes: z.number(),
    averageComments: z.number(),
    keywords: z.array(z.object({
      keyword: z.string(),
      count: z.number(),
      percentage: z.number(),
    })),
    titlePatterns: z.array(z.object({
      pattern: z.string(),
      count: z.number(),
      examples: z.array(z.string()),
    })),
    competitors: z.array(z.object({
      channelId: z.string(),
      channelName: z.string(),
      latestVideos: z.array(z.any()).max(280).default([]),
      mostViewedVideos: z.array(z.any()).max(280).default([]),
      uploadFrequency: z.string(),
      averageViews: z.number(),
      totalVideos: z.number(),
    })),
    videos: z.array(z.any()).max(280),
    channelVideos: z.array(z.any()).max(50).optional(),
    videoTranscripts: z.array(z.object({ videoId: z.string().max(64), title: z.string().max(300).optional(), language: z.string().max(40).nullable(), text: z.string().max(9000) })).max(8).optional(),
    visualSamples: z.array(z.object({ videoId: z.string().max(64), title: z.string().max(300), channelTitle: z.string().max(200), thumbnail: z.string().max(500) })).max(6).optional(),
    generatedAt: z.string(),
    sampling: z.object({ mode: z.enum(['date-window', 'reference-channels-latest']).optional(), days: z.number().int().min(1).max(365), publishedAfter: z.string().max(40), publishedBefore: z.string().max(40), channelCount: z.number().int().min(1).max(35) }).optional(),
  }),
});

export type AIAnalysisInput = z.infer<typeof AIAnalysisSchema>;
