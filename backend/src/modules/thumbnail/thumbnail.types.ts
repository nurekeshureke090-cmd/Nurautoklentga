import { z } from 'zod';
import { type ResearchResult } from '../research/research.types.js';
import { type AIAnalysisResponse } from '../ai/ai.types.js';
import { type VideoIdea } from '../video-ideas/video-ideas.types.js';

// Thumbnail color palette
export interface ThumbnailColors {
  primary: string;
  secondary: string;
  accent: string;
  highlight: string;
}

// Text overlay
export interface ThumbnailText {
  primary: string;
  secondary: string;
}

// Visual elements
export interface VisualElements {
  background: string;
  foreground: string;
  focus: string;
  hiddenDetails: string[];
}

// Composition
export interface ThumbnailComposition {
  rule: string;
  subjectPosition: string;
  textPosition: string;
  depthLayers: number;
}

// Full thumbnail
export interface Thumbnail {
  concept: string;
  prompt: string;
  visualElements: VisualElements;
  colors: ThumbnailColors;
  textOverlay: ThumbnailText;
  composition: ThumbnailComposition;
  mood: string;
  style: string;
}

// Request
export interface ThumbnailRequest {
  idea: VideoIdea;
  research: ResearchResult;
  analysis: AIAnalysisResponse;
}

// Response
export interface ThumbnailResponse {
  thumbnail: Thumbnail;
}

// Zod schemas
export const ThumbnailColorsSchema = z.object({
  primary: z.string(),
  secondary: z.string(),
  accent: z.string(),
  highlight: z.string(),
});

export const ThumbnailTextSchema = z.object({
  primary: z.string(),
  secondary: z.string(),
});

export const VisualElementsSchema = z.object({
  background: z.string(),
  foreground: z.string(),
  focus: z.string(),
  hiddenDetails: z.array(z.string()),
});

export const ThumbnailCompositionSchema = z.object({
  rule: z.string(),
  subjectPosition: z.string(),
  textPosition: z.string(),
  depthLayers: z.number(),
});

export const ThumbnailSchema = z.object({
  concept: z.string(),
  prompt: z.string(),
  visualElements: VisualElementsSchema,
  colors: ThumbnailColorsSchema,
  textOverlay: ThumbnailTextSchema,
  composition: ThumbnailCompositionSchema,
  mood: z.string(),
  style: z.string(),
});

export const ThumbnailRequestSchema = z.object({
  idea: z.any().optional(),
  research: z.any().optional(),
  analysis: z.any().optional(),
});