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
      latestVideos: z.array(z.any()),
      mostViewedVideos: z.array(z.any()),
      uploadFrequency: z.string(),
      averageViews: z.number(),
      totalVideos: z.number(),
    })),
    videos: z.array(z.any()),
    generatedAt: z.string(),
    sampling: z.object({ days: z.number().int().min(1).max(365), publishedAfter: z.string().max(40), publishedBefore: z.string().max(40), channelCount: z.number().int().min(1).max(12) }).optional(),
  }),
});

export type AIAnalysisInput = z.infer<typeof AIAnalysisSchema>;