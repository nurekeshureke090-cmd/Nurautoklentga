import { type ResearchResult } from '../research/research.types.js';
import { type AIAnalysisResponse } from '../ai/ai.types.js';
import { z } from 'zod';

export type { ResearchResult, AIAnalysisResponse };

export interface VideoIdea {
  id: number;
  title: string;
  hook: string;
  summary: string;
  whyItWillWork: string;
  targetEmotion: string;
  viralScore: number;
  estimatedCTR: string;
  estimatedRetention: string;
  competition: 'Low' | 'Medium' | 'High';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  estimatedDuration: string;
  thumbnailConcept: string;
  thumbnailText: string;
  searchKeywords: string[];
  targetAudience: string;
  seriesPotential: number;
  contentGapUsed: string;
  risks: string[];
  nextPossibleVideos: string[];
  inspiredByVideos: number[];
  patternUsed: string;
  competitorWeakness: string;
  /** Roblox niche only: the game to play and what to record. */
  robloxGame?: string;
  recordingPlan?: string[];
  /** Baki Niche/Subniche framework (optional, backward-compatible). */
  direction?: string;
  niche?: string;
  subniche?: string;
  formatType?: string;
  topicLifecycle?: 'Hype' | 'Evergreen';
  monetizationRisk?: 'Low' | 'Medium' | 'High';
  riskNote?: string;
  validationChecklist?: string[];
  rpmEstimateNote?: string;
  crossNicheTwists?: string[];
}

export interface ScoredIdea extends VideoIdea {
  score: number;
  scoreBreakdown: {
    viralPotential: number;
    competitionGap: number;
    audienceFit: number;
    originality: number;
    executionFeasibility: number;
  };
}

export interface VideoIdeaRequest {
  research: ResearchResult;
  analysis: AIAnalysisResponse;
}

export interface VideoIdeaResponse {
  ideas: VideoIdea[];
  topIdeas: ScoredIdea[];
}

// Maximum produced by the competitor sampler: 35 channels × 8 videos.
export const MAX_RESEARCH_VIDEOS = 280;
export const VideoIdeaSchema = z.object({
  research: z.object({
    niche: z.string().min(1).max(300),
    language: z.string().max(40),
    videoCount: z.number().finite().nonnegative(),
    averageViews: z.number().finite().nonnegative(),
    videos: z.array(z.object({
      title: z.string().max(1000),
      viewCount: z.number().finite().nonnegative(),
    }).passthrough()).min(1).max(MAX_RESEARCH_VIDEOS),
    competitors: z.array(z.object({
      channelName: z.string().max(300),
      averageViews: z.number().finite().nonnegative(),
      uploadFrequency: z.string().max(200),
    }).passthrough()).max(100).default([]),
    source: z.literal('channel').optional(),
  }).passthrough(),
  // AI providers sometimes return optional fields in a different shape.
  analysis: z.object({}).passthrough(),
});

export type VideoIdeaInput = z.infer<typeof VideoIdeaSchema>;