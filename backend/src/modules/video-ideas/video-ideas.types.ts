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

export const VideoIdeaSchema = z.object({
  research: z.any().optional(),
  analysis: z.any().optional(),
});

export type VideoIdeaInput = z.infer<typeof VideoIdeaSchema>;