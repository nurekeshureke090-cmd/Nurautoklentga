import { z } from 'zod';
import { type ResearchResult } from '../research/research.types.js';
import { type AIAnalysisResponse } from '../ai/ai.types.js';
import { type VideoIdea } from '../video-ideas/video-ideas.types.js';

// Script part structure
export interface ScriptPart {
  part: number;
  timecode: string;
  /** Erkin matn: intro | story_1 | chapter_7 | conclusion ... — uzun skriptda qismlar ko'p */
  type: string;
  /** Qism haqida qisqa mazmun (kadr/rasm uchun emas) */
  content: string;
  /** Bitta kinematik rasm uchun tavsif */
  visual: string;
  /** Ovoz uchun AYNAN o'qiladigan narration matni (so'zma-so'z) */
  audio: string;
  tone: string;
  /** Taxminiy narration davomiyligi (sekund) — kadr soni va video bo'laklash uchun */
  durationSeconds?: number;
}

// Script metadata
export interface ScriptMetadata {
  totalDuration: string;
  wordCount: number;
  estimatedWordsPerMinute: number;
  tone: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  productionTips: string[];
}

// Full script
export interface Script {
  title: string;
  hook: string;
  structure: ScriptPart[];
  metadata: ScriptMetadata;
}

// Request
export interface ScriptRequest {
  idea: VideoIdea;
  research: ResearchResult;
  analysis: AIAnalysisResponse;
}

// Response
export interface ScriptResponse {
  script: Script;
}

// Zod schemas
// zod v4: missing key "nonoptional" xatosi olmasligi uchun .optional() shart
export const ScriptRequestSchema = z.object({
  idea: z.any().optional(),
  research: z.any().optional(),
  analysis: z.any().optional(),
});

export const ScriptPartSchema = z.object({
  part: z.number(),
  timecode: z.string(),
  type: z.string(),
  content: z.string(),
  visual: z.string(),
  audio: z.string(),
  tone: z.string(),
  durationSeconds: z.number().optional(),
});

export const ScriptMetadataSchema = z.object({
  totalDuration: z.string(),
  wordCount: z.number(),
  estimatedWordsPerMinute: z.number(),
  tone: z.string(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  productionTips: z.array(z.string()),
});

export const ScriptSchema = z.object({
  title: z.string(),
  hook: z.string(),
  structure: z.array(ScriptPartSchema),
  metadata: ScriptMetadataSchema,
});

export type ScriptPartInput = z.infer<typeof ScriptPartSchema>;
export type ScriptMetadataInput = z.infer<typeof ScriptMetadataSchema>;
export type ScriptInput = z.infer<typeof ScriptSchema>;