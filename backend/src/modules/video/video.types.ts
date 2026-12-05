import { z } from 'zod';

export interface VideoPart {
  part: number;
  audioUrl: string;
  /** Birinchi kadr (orqaga moslik uchun) */
  imageUrl?: string;
  /** Shu qism uchun barcha kadrlar — audio ular orasida teng bo'laklanadi */
  imageUrls?: string[];
  /** Veo bilan yaratilgan video kliplar indekslari (imageUrls ichida) */
  videoIndices?: number[];
  duration?: number;
  text?: string;
}

export interface VideoGenerationRequest {
  title: string;
  parts: VideoPart[];
  resolution?: '1920x1080' | '1280x720' | '1080x1920';
  fps?: number;
  /** O'tish uslubi. cinematic — yumshoq kino o'tishlari (standart) */
  transition?: 'none' | 'fade' | 'slide' | 'cinematic' | 'dynamic';
  backgroundMusic?: string;
}

export interface VideoGenerationResponse {
  videoPath: string;
  videoUrl: string;
  size: number;
  duration: number;
  parts: number;
  /** Jami kadrlar (segmentlar) soni */
  shots?: number;
  resolution: string;
  generatedAt: string;
}

const VideoPartSchema = z
  .object({
    part: z.number().int().min(1),
    // Bo'sh url bilan FFmpeg ishga tushmasin — validatsiya 400 bersin
    audioUrl: z.string().min(1),
    imageUrl: z.string().min(1).optional(),
    imageUrls: z.array(z.string().min(1)).min(1).optional(),
    videoIndices: z.array(z.number().int().min(0)).optional(),
    duration: z.number().optional(),
    text: z.string().optional(),
  })
  .refine((part) => Boolean(part.imageUrls?.length || part.imageUrl), {
    message: 'imageUrl yoki imageUrls majburiy',
  });

export const VideoGenerationSchema = z.object({
  title: z.string().min(1).max(200),
  parts: z.array(VideoPartSchema).min(1).max(50),
  resolution: z.enum(['1920x1080', '1280x720', '1080x1920']).optional().default('1920x1080'),
  fps: z.number().min(24).max(60).optional().default(30),
  transition: z.enum(['none', 'fade', 'slide', 'cinematic', 'dynamic']).optional().default('cinematic'),
  backgroundMusic: z.string().optional(),
});

export type VideoGenerationInput = z.infer<typeof VideoGenerationSchema>;
