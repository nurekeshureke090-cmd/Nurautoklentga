import { z } from 'zod';
import { type ResearchResult } from '../research/research.types.js';
import { type AIAnalysisResponse } from '../ai/ai.types.js';
import { type Script } from '../script/script.types.js';

export interface ImageGenerationRequest {
  script: Script;
  research: ResearchResult;
  analysis: AIAnalysisResponse;
  /** Har bir qism uchun nechta kadr (1..12). Berilmasa davomiylikdan hisoblanadi */
  shotsPerPart?: number;
  secondsPerShot?: number;
}

export interface ImagePart {
  part: number;
  timecode: string;
  type: string;
  content: string;
  visual: string;
  audio: string;
  tone: string;
  durationSeconds?: number;
  imagePrompt: string;
  /** Birinchi kadr (orqaga moslik uchun) */
  imageUrl?: string;
  /** Shu qism uchun barcha kadrlar — `/storage/images/...` */
  shots?: string[];
  shotPrompts?: string[];
}

export interface ImageGenerationResponse {
  images: ImagePart[];
  /** Jami kadrlar soni (qismlar soni emas) */
  totalImages: number;
}

// zod v4: missing key uchun "nonoptional" xatosi olmaslik uchun .optional() shart.
// Real validatsiyani controller o'zida qiladi (maydon bo'lmasa toza 400 qaytaradi).
export const ImageGenerationSchema = z.object({
  script: z.any().optional(),
  research: z.any().optional(),
  analysis: z.any().optional(),
  shotsPerPart: z.number().int().min(1).max(12).optional(),
  secondsPerShot: z.number().min(2).max(15).optional(),
});
