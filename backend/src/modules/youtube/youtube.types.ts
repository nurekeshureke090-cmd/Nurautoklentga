import { z } from 'zod';

export interface YouTubeAccount {
  id: number;
  user_id: number;
  channel_id: string;
  channel_name: string;
  channel_handle: string | null;
  thumbnail: string | null;
  subscriber_count: number;
  access_token: string;
  refresh_token: string;
  token_expiry: string | null;
  connected_at: string;
  updated_at: string;
}

export interface YouTubeChannelInfo {
  id: string;
  name: string;
  handle: string | null;
  thumbnail: string | null;
  subscriberCount: number;
}

export interface YouTubeTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  scope: string;
}

export interface YouTubeOAuthState {
  userId: number;
  returnUrl?: string;
}

// Video upload types
export interface VideoUploadOptions {
  title: string;
  description: string;
  privacyStatus?: 'public' | 'unlisted' | 'private';
  categoryId?: string;
  tags?: string[];
  language?: string;
  madeForKids?: boolean;
}

export interface VideoUploadResponse {
  id: string;
  title: string;
  description: string;
  url: string;
  thumbnail: string;
  uploadDate: string;
  privacyStatus: string;
}

/**
 * Resumable upload modeli: backend faqat sessiya URL'ni beradi, videoning
 * o'zi brauzerdan to'g'ridan-to'g'ri Google serverlariga PUT qilib yuklanadi.
 */
export interface ResumableSessionResponse {
  sessionUrl: string;
  /** Sessiya allaqachon yakunlangan bo'lsa (qayta urinishda) — video ma'lumotlari */
  video?: VideoUploadResponse;
}

// Analytics types
export interface AnalyticsOptions {
  startDate: string;
  endDate: string;
  metrics: string[];
  dimensions?: string[];
  filters?: string;
}

export interface AnalyticsResponse {
  kind: string;
  etag: string;
  columnHeaders: Array<{
    name: string;
    columnType: string;
    dataType: string;
  }>;
  rows: Array<Array<string | number>>;
  totalResults: number;
}

// Zod schemas
export const YouTubeConnectSchema = z.object({
  returnUrl: z.string().optional(),
});

export const YouTubeDisconnectSchema = z.object({
  confirm: z.boolean().optional(),
});

export const VideoUploadSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().max(5000).optional(),
  privacyStatus: z.enum(['public', 'unlisted', 'private']).default('public'),
  categoryId: z.string().optional(),
  tags: z.array(z.string()).max(500).optional(),
  language: z.string().default('en'),
  madeForKids: z.boolean().default(false),
});

export const AnalyticsSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  metrics: z.array(z.string()).min(1),
  dimensions: z.array(z.string()).optional(),
  filters: z.string().optional(),
});

export type VideoUploadInput = z.infer<typeof VideoUploadSchema>;
export type AnalyticsInput = z.infer<typeof AnalyticsSchema>;
// Browser OAuth: only public channel metadata is sent to the server, never the Google token.
export const BrowserChannelAnalysisSchema = z.object({
  channelName: z.string().trim().min(1).max(200),
  subscriberCount: z.number().int().nonnegative().safe(),
  videos: z.array(z.object({
    title: z.string().max(500),
    viewCount: z.number().int().nonnegative().safe(),
    likeCount: z.number().int().nonnegative().safe(),
    commentCount: z.number().int().nonnegative().safe(),
    duration: z.string().max(80),
    publishedAt: z.string().max(80).refine((value) => !value || Number.isFinite(Date.parse(value))),
  })).max(20),
});

// Channel analysis (AI) — kanal statistikasi asosida yo'nalish tavsiyasi
export const CHANNEL_ANALYSIS_TOPICS = [
  'tarixiy hujjatli film',
  'true crime',
  "qahramonlar hikoyasi",
  'ilmiy ommabop',
  'biografiya',
  'shorts',
  'sirlar va afsonalar',
] as const;

export interface ChannelAnalysisInput {
  channelName: string;
  subscriberCount: number;
  videos: Array<{
    title: string;
    viewCount: number;
    likeCount: number;
    commentCount: number;
    duration: string;
    publishedAt: string;
  }>;
  topics: string[];
}

export interface ChannelAnalysisResult {
  summary: string;
  bestTopics: Array<{
    topic: string;
    reason: string;
    confidence: number;
    suggestedTitle: string;
    keywords: string[];
  }>;
  workingPatterns: string[];
  weakSpots: string[];
  recommendedDuration: string;
  audience: string;
  nextActions: string[];
}

export const RetentionExplanationSchema = z.object({
  title: z.string().max(300),
  drops: z.array(z.object({ from: z.number().finite().min(0), to: z.number().finite().min(0), lossPoints: z.number().finite().min(0).max(1000), excerpt: z.string().max(400).nullable() })).min(1).max(5),
});

// Transkript tahlili request
export const TranscriptAnalysisSchema = z.object({
  videoId: z.string().min(5),
  title: z.string().min(1).optional(),
  text: z.string().min(20).optional(),
  durationSec: z.number().min(0).optional(),
  lang: z.string().max(12).optional(),
});
