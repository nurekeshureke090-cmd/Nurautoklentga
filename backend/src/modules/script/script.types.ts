import { z } from 'zod';
import { MAX_RESEARCH_VIDEOS, VideoIdeaSchema } from '../video-ideas/video-ideas.types.js';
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
  factCheck?: string[];
}

// Request
export interface ScriptRequest {
  idea: VideoIdea;
  research: ResearchResult;
  analysis: AIAnalysisResponse;
  durationMinutes?: number;
  section?: ScriptSection;
  qualityRepair?: boolean;
  language?: "en" | "uz" | "ru" | "es";
}

export interface ScriptSection {
  index: number;
  count: number;
  totalMinutes: number;
  targetWords: number;
  previousNarration: string;
}

// Response
export interface ScriptResponse {
  script: Script;
}

// Zod schemas
// zod v4: missing key "nonoptional" xatosi olmasligi uchun .optional() shart
export const ScriptRequestSchema = VideoIdeaSchema.extend({
  research: VideoIdeaSchema.shape.research.extend({
    // Manual-title scripts may have no market sample. Other callers still need videos.
    manualTopic: z.literal(true).optional(),
    videos: z.array(z.object({ title: z.string().max(1000), viewCount: z.number().finite().nonnegative() }).passthrough()).max(MAX_RESEARCH_VIDEOS),
    wikinews: z.object({
      query: z.string().min(1).max(200), fetchedAt: z.string().max(40), ideaTitle: z.string().min(1).max(200).optional(),
      article: z.object({
        pageId: z.number().int().positive().safe(), title: z.string().min(1).max(200),
        url: z.string().max(100).regex(/^https:\/\/en\.wikinews\.org\/\?curid=\d+$/),
        extract: z.string().min(300).max(5500),
      }).refine(a => a.url === `https://en.wikinews.org/?curid=${a.pageId}`),
    }).optional(),
    wikipedia: z.object({
      query: z.string().min(3).max(200), fetchedAt: z.string().max(40),
      articles: z.array(z.object({
        pageId: z.number().int().positive().safe(), title: z.string().min(1).max(200),
        url: z.string().max(100).regex(/^https:\/\/en\.wikipedia\.org\/\?curid=\d+$/),
        extract: z.string().min(100).max(5500),
      }).refine(a => a.url === `https://en.wikipedia.org/?curid=${a.pageId}`)).min(1).max(3),
    }).optional(),
  }).refine(r => r.manualTopic ? r.videoCount === 0 && r.videos.length === 0 : r.videos.length > 0, { message: 'Research sample is required unless this is an explicit manual topic.' }),
  idea: z.object({ title: z.string().min(1).max(300) }).passthrough(),
  durationMinutes: z.number().min(1).max(20).optional(),
  section: z.object({
    index: z.number().int().min(1).max(8), count: z.number().int().min(2).max(8),
    totalMinutes: z.number().min(1).max(20), targetWords: z.number().int().min(30).max(1200),
    previousNarration: z.string().max(16000),
  }).refine(s => s.index <= s.count).optional(),
  qualityRepair: z.boolean().optional(),
  language: z.enum(["en", "uz", "ru", "es"]).optional(),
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
  factCheck: z.array(z.string()).optional(),
});

export type ScriptPartInput = z.infer<typeof ScriptPartSchema>;
export type ScriptMetadataInput = z.infer<typeof ScriptMetadataSchema>;
export type ScriptInput = z.infer<typeof ScriptSchema>;
/** POST /script/wizard — loyiha ustasi uchun to'liq ovoz matni */
export const WizardScriptSchema = z.object({
  topic: z.string().min(2).max(300),
  genre: z.string().max(80).optional(),
  durationMinutes: z.number().min(1).max(120).optional(),
  language: z.string().max(16).optional(),
  styles: z.array(z.string()).max(10).optional(),
  format: z.string().max(16).optional(),
  channelSummary: z.string().max(4000).nullish(),
  bestTopics: z.array(z.string()).max(20).optional(),
  mode: z.enum(['analyze', 'auto']).optional(),
});
