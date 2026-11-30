/**
 * API Client for NurAuto Backend
 * Handles all HTTP requests with security best practices
 */

import {
  getAccessToken,
  setAccessToken,
  clearAccessToken,
  getCsrfToken,
  generateCsrfToken,
  checkRateLimit,
  sanitizeInput,
} from './security';
import { DEMO, demoRespond } from './demo';
import { uz } from './translations';
import type {
  APIResponse,
  User,
  YouTubeChannel,
  YouTubeStats,
  YouTubeVideo,
  Niche,
  ResearchResult,
  AIAnalysisResponse,
  VideoIdeasResponse,
  Script,
  Thumbnail,
  AudioLanguages,
  AudioLanguageCode,
  EdgeVoice,
  DemoAudio,
  VoiceoverResponse,
  VoiceSettings,
  ImageGenerationResponse,
  VideoPartInput,
  VideoGenerationResponse,
  VideoResolution,
  StoredVideo,
  PrivacyStatus,
  VideoUploadResponse,
} from '@/types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4502';

/**
 * Base URL for the newer modules (audio, image).
 *
 * The production reverse proxy exposes a generic `/api/` location that maps to the
 * backend root (nginx: `location /api/ { proxy_pass http://localhost:4502/; }`), while
 * the `/audio`, `/image` and `/storage` routes have no dedicated location block. Routing
 * these modules through `/api/` keeps voiceover generation, image generation and media
 * playback working on the live domain without touching the server configuration.
 *
 * When NEXT_PUBLIC_API_URL already points straight at the backend (local dev on
 * :4502) the prefix is unnecessary and would 404.
 */
const PROXY_BASE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(API_BASE)
  ? API_BASE
  : `${API_BASE.replace(/\/$/, '')}/api`;

/** Absolute URLs and data/blob URIs pass through, backend paths get the proxy base */
function toMediaUrl(value?: string): string {
  if (!value) return '';
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  return `${PROXY_BASE}${value.startsWith('/') ? '' : '/'}${value}`;
}

/** Turns a backend audio path (`/storage/audio/x.mp3`) into a playable URL */
export function audioFileUrl(pathOrUrl?: string): string {
  return toMediaUrl(pathOrUrl);
}

/** Turns a backend image value (data-URI or `/storage/...` path) into a renderable src */
export function imageFileUrl(value?: string): string {
  return toMediaUrl(value);
}

/** Turns a backend video path (`/storage/videos/x.mp4`) into a playable URL */
export function videoFileUrl(pathOrUrl?: string): string {
  return toMediaUrl(pathOrUrl);
}

// ===== Custom Error =====
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ===== Core Fetch Wrapper =====
async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {},
  base: string = API_BASE,
  timeoutMs: number = 60_000,
  allowAuthRetry: boolean = true,
): Promise<T> {
  // Demo mode: return local mock data (visual QA only, never in production)
  if (DEMO) {
    let bodyJson: unknown;
    if (options.body && typeof options.body === 'string') {
      try {
        bodyJson = JSON.parse(options.body);
      } catch {}
    }
    const demoResult = await demoRespond(options.method ?? 'GET', endpoint, bodyJson);
    if (demoResult !== undefined) return demoResult as T;
  }

  // Rate limiting
  const rateLimitKey = `${options.method ?? 'GET'}:${endpoint}`;
  if (!checkRateLimit(rateLimitKey, 30, 60_000)) {
    throw new ApiError(429, 'Too many requests. Please slow down.');
  }

  const token = getAccessToken();
  const csrfToken = getCsrfToken() ?? generateCsrfToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-CSRF-Token': csrfToken,
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Don't set Content-Type for FormData
  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${base}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
      credentials: 'include', // for httpOnly cookies (refresh token)
    });

    clearTimeout(timeoutId);

    // Handle token refresh on 401
    if (response.status === 401 && endpoint !== '/auth/refresh') {
      // FAQAT BIR MARTA retry: cheksiz refresh→retry zanjiriga yo'l qo'ymaymiz
      if (allowAuthRetry) {
        const refreshed = await tryRefreshToken();
        if (refreshed) {
          return apiFetch<T>(endpoint, options, base, timeoutMs, false);
        }
      }
      clearAccessToken();
      throw new ApiError(401, 'Session expired. Please login again.');
    }

    const data: APIResponse<T> = await response.json();

    if (!response.ok || !data.success) {
      throw new ApiError(response.status, data.message ?? 'Request failed', data);
    }

    return data.data;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(408, 'Request timed out. Please try again.');
    }
    throw new ApiError(0, 'Network error. Please check your connection.');
  }
}

// ===== Token Refresh =====
/**
 * Parallel refresh dedupe: sahifa ochilganda bir nechta 401 so'rov bir vaqtda
 * refreshga urilsa, hammasi BITTA refresh oqimiga ulanadi. Har biri alohida
 * refresh qilsa, birinchisi tokeni yangilab, qolganlari eski (allaqachon
 * iste'mol qilingan) tokenni yuboradi → "invalid refresh token" → cookie
 * o'chadi → foydalanuvchi tizimdan tashlanadi.
 */
let refreshInFlight: Promise<boolean> | null = null;

export async function tryRefreshToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = doRefreshToken().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function doRefreshToken(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
    });

    if (!response.ok) return false;

    const data: APIResponse<{ accessToken: string }> = await response.json();
    if (data.success && data.data.accessToken) {
      setAccessToken(data.data.accessToken);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ===== Auth API =====
export const authApi = {
  getGoogleAuthUrl(): string {
    return `${API_BASE}/auth/google`;
  },

  async getMe(): Promise<User> {
    return apiFetch<User>('/auth/me');
  },

  /**
   * Mehmon sessiyasi. Server GUEST_MODE=true bo'lsa token qaytaradi,
   * aks holda 404 — u holda oddiy Google login oqimi ishlatiladi.
   * Rejim yoqilganini faqat server biladi, frontendda sozlama kerak emas.
   */
  async guestLogin(): Promise<string | null> {
    try {
      const res = await fetch(`${API_BASE}/auth/guest`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data?.accessToken ?? null;
    } catch {
      return null;
    }
  },

  async logout(): Promise<void> {
    await apiFetch<void>('/auth/logout');
    clearAccessToken();
  },
};

// ===== YouTube API =====
export const youtubeApi = {
  async getConnectUrl(): Promise<{ authUrl: string; state: string }> {
    return apiFetch('/youtube/connect');
  },

  async getChannel(): Promise<YouTubeChannel> {
    return apiFetch('/youtube/channel');
  },

  async getStats(): Promise<YouTubeStats> {
    return apiFetch('/youtube/stats');
  },

  async getVideos(maxResults = 10): Promise<YouTubeVideo[]> {
    return apiFetch(`/youtube/videos?maxResults=${maxResults}`);
  },

  async uploadVideo(
    file: File,
    title: string,
    description: string,
    privacyStatus: 'public' | 'unlisted' | 'private' = 'private',
    tags?: string[]
  ) {
    const formData = new FormData();
    formData.append('video', file);
    formData.append('title', sanitizeInput(title));
    formData.append('description', sanitizeInput(description));
    formData.append('privacyStatus', privacyStatus);
    if (tags && tags.length > 0) {
      formData.append('tags', JSON.stringify(tags));
    }

    // Custom fetch for FormData (no Content-Type header)
    const token = getAccessToken();
    const response = await fetch(`${API_BASE}/youtube/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token ?? ''}`,
      },
      body: formData,
      credentials: 'include',
    });

    const data = await response.json();
    if (!data.success) throw new ApiError(response.status, data.message);
    return data.data;
  },

  async disconnect(): Promise<void> {
    return apiFetch('/youtube/disconnect');
  },
};

// ===== Model Settings API (rasm modeli tanlash) =====
export interface ImageModelInfo {
  name: string;
  displayName: string;
  description: string;
}

export interface ModelSettingsData {
  models: ImageModelInfo[];
  activeModel: string;
  fallbackChain: string[];
}

export interface ModelTestResult {
  model: string;
  ok: boolean;
  mimeType?: string;
  sizeBytes?: number;
  responseTimeMs: number;
}

export const modelSettingsApi = {
  /** GET /model-settings/models — jonli model ro'yxati + aktiv model */
  async getModels(): Promise<ModelSettingsData> {
    return apiFetch<ModelSettingsData>('/model-settings/models', {}, PROXY_BASE, 30_000);
  },

  /** POST /model-settings/select — aktiv modelni almashtirish */
  async select(model: string): Promise<{ activeModel: string }> {
    return apiFetch<{ activeModel: string }>(
      '/model-settings/select',
      { method: 'POST', body: JSON.stringify({ model }) },
      PROXY_BASE,
    );
  },

  /** POST /model-settings/test — modelni test rasm bilan tekshirish */
  async test(model: string): Promise<ModelTestResult> {
    return apiFetch<ModelTestResult>(
      '/model-settings/test',
      { method: 'POST', body: JSON.stringify({ model }) },
      PROXY_BASE,
      90_000,
    );
  },
};

// ===== Research API =====
export const researchApi = {
  async getNiches(): Promise<Niche[]> {
    return apiFetch('/research/niches');
  },

  async analyzeNiche(niche: string): Promise<ResearchResult> {
    return apiFetch('/research/analyze', {
      method: 'POST',
      body: JSON.stringify({ niche: sanitizeInput(niche) }),
    });
  },
};

// ===== AI API =====
export const aiApi = {
  async analyze(research: ResearchResult): Promise<AIAnalysisResponse> {
    return apiFetch('/ai/analyze', {
      method: 'POST',
      body: JSON.stringify({ research }),
    });
  },
};

// ===== Video Ideas API =====
export const videoIdeasApi = {
  async generate(
    research: ResearchResult,
    analysis: AIAnalysisResponse['analysis']
  ): Promise<VideoIdeasResponse> {
    return apiFetch('/video-ideas/generate', {
      method: 'POST',
      body: JSON.stringify({ research, analysis }),
    });
  },
};

// ===== Script API =====
export const scriptApi = {
  async generate(
    idea: VideoIdeasResponse['ideas'][0],
    research: ResearchResult,
    analysis: AIAnalysisResponse['analysis']
  ): Promise<{ script: Script }> {
    return apiFetch('/script/generate', {
      method: 'POST',
      body: JSON.stringify({ idea, research, analysis }),
    });
  },
};

// ===== Thumbnail API =====
export const thumbnailApi = {
  async generate(
    idea: VideoIdeasResponse['ideas'][0],
    research: ResearchResult,
    analysis: AIAnalysisResponse['analysis']
  ): Promise<{ thumbnail: Thumbnail }> {
    return apiFetch('/thumbnail/generate', {
      method: 'POST',
      body: JSON.stringify({ idea, research, analysis }),
    });
  },
};

// ===== Audio (voiceover) API =====

/** Numeric slider value → Edge TTS hint (e.g. `+12%`, `-20Hz`) */
function prosody(value: number, unit: '%' | 'Hz'): string {
  const rounded = Math.round(value);
  return `${rounded >= 0 ? '+' : ''}${rounded}${unit}`;
}

export const audioApi = {
  /** GET /audio/languages — curated voices grouped by language */
  async getLanguages(): Promise<AudioLanguages> {
    return apiFetch('/audio/languages', {}, PROXY_BASE);
  },

  /** GET /audio/voices — full Edge TTS voice catalogue */
  async listVoices(filters?: {
    language?: string;
    locale?: string;
    gender?: 'Male' | 'Female';
  }): Promise<EdgeVoice[]> {
    const params = new URLSearchParams();
    if (filters?.language) params.set('language', filters.language);
    if (filters?.locale) params.set('locale', filters.locale);
    if (filters?.gender) params.set('gender', filters.gender);
    const query = params.toString();
    return apiFetch(`/audio/voices${query ? `?${query}` : ''}`, {}, PROXY_BASE);
  },

  /** POST /audio/demo — short sample of a single voice */
  async generateDemo(
    voice: string,
    language: AudioLanguageCode = 'en',
    text?: string
  ): Promise<DemoAudio> {
    return apiFetch(
      '/audio/demo',
      {
        method: 'POST',
        body: JSON.stringify({ voice, language, ...(text?.trim() ? { text: sanitizeInput(text) } : {}) }),
      },
      PROXY_BASE
    );
  },

  /** POST /audio/generate — voiceover for every part of a script (auth required) */
  async generateVoiceover(
    script: Script,
    settings: VoiceSettings
  ): Promise<VoiceoverResponse> {
    return apiFetch(
      '/audio/generate',
      {
        method: 'POST',
        body: JSON.stringify({
          script,
          voice: settings.voice,
          language: settings.language,
          rate: prosody(settings.rate, '%'),
          volume: prosody(settings.volume, '%'),
          pitch: prosody(settings.pitch, 'Hz'),
        }),
      },
      PROXY_BASE,
      // Scripts with several parts are synthesised sequentially on the backend
      180_000
    );
  },
};

// ===== Image (visual / storyboard) API =====

export interface PromptItem {
  partNumber: number;
  shotIndex: number;
  prompt: string;
  visual: string;
}

export interface PromptsResponse {
  prompts: PromptItem[];
  plan: Array<{ partNumber: number; shotCount: number }>;
}

export interface ImageUploadItem {
  partNumber: number;
  shotIndex: number;
  mimeType: string;
  data: string;
}

export interface ImageUploadResult {
  uploaded: Array<{ partNumber: number; shotIndex: number; url: string }>;
}

export const imageApi = {
  /**
   * POST /image/generate — server-side generation (legacy fallback).
   */
  async generate(
    script: Script,
    research: ResearchResult,
    analysis: AIAnalysisResponse['analysis'],
    shotsPerPart?: number
  ): Promise<ImageGenerationResponse> {
    return apiFetch(
      '/image/generate',
      {
        method: 'POST',
        body: JSON.stringify({ script, research, analysis, shotsPerPart }),
      },
      PROXY_BASE,
      1_800_000
    );
  },

  /**
   * POST /image/prompts — get all shot prompts without generating images.
   * Frontend generates images client-side with user's own Google AI key.
   */
  async getPrompts(
    script: Script,
    research: ResearchResult,
    analysis: AIAnalysisResponse['analysis'],
    shotsPerPart?: number
  ): Promise<PromptsResponse> {
    return apiFetch(
      '/image/prompts',
      {
        method: 'POST',
        body: JSON.stringify({ script, research, analysis, shotsPerPart }),
      },
      PROXY_BASE,
      30_000
    );
  },

  /**
   * POST /image/upload — upload client-generated images (base64) to backend storage.
   */
  async uploadImages(images: ImageUploadItem[]): Promise<ImageUploadResult> {
    return apiFetch(
      '/image/upload',
      {
        method: 'POST',
        body: JSON.stringify({ images }),
      },
      PROXY_BASE,
      120_000
    );
  },

  /**
   * POST /image/upload-video — upload Veo-generated video clips to backend storage.
   */
  async uploadVideos(
    videos: Array<{ partNumber: number; shotIndex: number; data: string }>
  ): Promise<ImageUploadResult> {
    return apiFetch(
      '/image/upload-video',
      {
        method: 'POST',
        body: JSON.stringify({ videos }),
      },
      PROXY_BASE,
      180_000
    );
  },
};

// ===== Jobs (background generation) API =====
/**
 * Cloudflare origin'ga 100s beradi (524). Uzun generatsiyalar (audio/image/video)
 * uchun: POST darhol jobId qaytaradi, natija polling bilan olinadi.
 */
export interface JobStatus {
  id: number;
  kind: 'audio' | 'image' | 'video';
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  total: number;
  message: string | null;
  result: unknown;
  error: string | null;
}

export const jobsApi = {
  async start(kind: 'audio' | 'image' | 'video', payload: unknown): Promise<{ id: number }> {
    return apiFetch(
      `/jobs/${kind}/start`,
      { method: 'POST', body: JSON.stringify(payload) },
      PROXY_BASE,
      30_000
    );
  },

  async status(id: number): Promise<JobStatus> {
    return apiFetch(`/jobs/${id}`, {}, PROXY_BASE, 30_000);
  },
};

/**
 * Job tugashini kutish — polling bilan (default 3s).
 * onJob — har polling'da chaqiriladi (progress ko'rsatish uchun).
 */
export async function waitForJob<T>(
  jobId: number,
  opts: { intervalMs?: number; timeoutMs?: number; onJob?: (job: JobStatus) => void } = {}
): Promise<T> {
  const { intervalMs = 3_000, timeoutMs = 3_600_000, onJob } = opts;
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const job = await jobsApi.status(jobId);
    onJob?.(job);

    if (job.status === 'completed') {
      return job.result as T;
    }
    if (job.status === 'failed') {
      throw new ApiError(500, job.error || 'Generatsiya xato bilan tugadi');
    }
    if (Date.now() > deadline) {
      throw new ApiError(408, 'Generatsiya juda uzoq davom etdi. Keyinroq holatni tekshiring.');
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

// ===== Video (final assembly) API =====
export const videoApi = {
  /**
   * POST /video/generate — FFmpeg renders one still+audio segment per part and
   * concatenates them. Encoding several segments can take many minutes.
   */
  async generate(payload: {
    title: string;
    parts: VideoPartInput[];
    resolution?: VideoResolution;
    fps?: number;
  }): Promise<VideoGenerationResponse> {
    return apiFetch(
      '/video/generate',
      {
        method: 'POST',
        body: JSON.stringify({
          title: sanitizeInput(payload.title).slice(0, 200),
          parts: payload.parts,
          resolution: payload.resolution ?? '1920x1080',
          fps: payload.fps ?? 30,
        }),
      },
      PROXY_BASE,
      // 10-15 daqiqalik video = o'nlab segment: FFmpeg VPS'da bir necha daqiqa ishlaydi
      1_800_000
    );
  },

  /** GET /video/list — previously rendered videos (public endpoint) */
  async list(): Promise<StoredVideo[]> {
    return apiFetch('/video/list', {}, PROXY_BASE);
  },
};

// ===== Upload API (final pipeline step) =====

/** Resumable yuklashda bitta PUT chunk hajmi — 256 KB'ga karrali bo'lishi shart */
const UPLOAD_CHUNK_SIZE = 8 * 1024 * 1024; // 8 MB

export type UploadProgressPhase = 'preparing' | 'uploading' | 'finalizing';

export interface UploadProgressInfo {
  /** 0..100 — yuklangan baytlar ulushi */
  percent: number;
  loaded: number;
  total: number;
  phase: UploadProgressPhase;
  /** Sekundlarda taxminiy qolgan vaqt (barqarorlashgach) */
  etaSeconds?: number;
}

/**
 * Video faylni YouTube'ga resumable protokol orqali yuklash.
 *
 * Asl muammo: avval video brauzerdan backendga ko'chirilib, so'ng backenddan
 * Google'ga bitta katta POST bilan yuborilardi. Bu ikki marta transfer,
 * Cloudflare 100s timeout va"92% da qotib qolish" sababi edi.
 *
 * Endi: backend faqat sessiya URL ochib beradi, videoning o'zi brauzerdan
 * TO'G'RIDAN-TO'G'RI Google serverlariga 8 MBlik PUT chunk'lari bilan yuklanadi:
 *  - real progress (har chunkda yangilanadi),
 *  - uzilsa qayta urinish (Google'ga qolgan joydan davom etish so'raladi),
 *  - timeout va hajm cheklovlari aylanib o'tiladi.
 */
export const uploadApi = {
  async upload(
    file: File,
    meta: { title: string; description: string; privacyStatus: PrivacyStatus; tags?: string[] },
    onProgress?: (info: UploadProgressInfo) => void
  ): Promise<VideoUploadResponse> {
    const total = file.size;

    const report = (phase: UploadProgressPhase, loaded: number) => {
      onProgress?.({
        percent: total > 0 ? Math.min(99.5, (loaded / total) * 100) : 0,
        loaded,
        total,
        phase,
      });
    };

    // Demo mode: fake a successful upload without touching the network
    if (DEMO) {
      const demo = demoRespond('POST', '/youtube/upload') as Promise<VideoUploadResponse> | undefined;
      if (demo) {
        onProgress?.({ percent: 50, loaded: Math.round(total / 2), total, phase: 'uploading' });
        onProgress?.({ percent: 100, loaded: total, total, phase: 'finalizing' });
        return demo;
      }
    }

    // ── 1-qadam: backend resumable sessiyani ochadi (token backendda saqlanadi) ──
    onProgress?.({ percent: 0, loaded: 0, total, phase: 'preparing' });
    const session = await apiFetch<{ sessionUrl: string; video?: VideoUploadResponse }>(
      '/youtube/upload/session',
      {
        method: 'POST',
        body: JSON.stringify({
          title: sanitizeInput(meta.title).slice(0, 100),
          description: sanitizeInput(meta.description).slice(0, 5000),
          privacyStatus: meta.privacyStatus,
          ...(meta.tags && meta.tags.length > 0 ? { tags: meta.tags.slice(0, 500) } : {}),
          fileSize: file.size,
          contentType: file.type || 'video/mp4',
        }),
      },
      PROXY_BASE,
      60_000
    );

    // Agar sessiya allaqachon yakunlangan bo'lsa (juda kam ehtimol) — darhol qaytaramiz
    if (session.video) return session.video;

    const sessionUrl: string = session.sessionUrl;

    // ── 2-qadam: videoni brauzerdan to'g'ridan-to'g'ri Google'ga PUT qilamiz ──
    const contentType = file.type || 'video/mp4';
    let offset = 0;
    let consecutiveFailures = 0;

    while (offset < total) {
      const end = Math.min(offset + UPLOAD_CHUNK_SIZE, total);
      const chunk = file.slice(offset, end);

      try {
        const res = await fetch(sessionUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': contentType,
            // Content-Length brauzer tomonidan o'zi qo'shiladi (forbidden header)
            'Content-Range': `bytes ${offset}-${end - 1}/${total}`,
          },
          body: chunk,
        });

        if (res.status === 201 || res.status === 200) {
          // Final chunk qabul qilindi — video resursi qaytadi
          const data = (await res.json().catch(() => null)) as any;
          onProgress?.({ percent: 100, loaded: total, total, phase: 'finalizing' });
          return {
            id: data?.id ?? '',
            title: data?.snippet?.title ?? meta.title,
            description: data?.snippet?.description ?? meta.description,
            url: data?.id ? `https://www.youtube.com/watch?v=${data.id}` : '',
            thumbnail: data?.snippet?.thumbnails?.default?.url ?? '',
            uploadDate: data?.snippet?.publishedAt ?? new Date().toISOString(),
            privacyStatus: data?.status?.privacyStatus ?? meta.privacyStatus,
          };
        }

        if (res.status !== 308) {
          const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          throw new ApiError(res.status, err.error?.message ?? uz.errors.uploadFailed);
        }

        // 308: chunk qabul qilindi, davom etamiz
        offset = end;
        consecutiveFailures = 0;
        report('uploading', offset);
      } catch (err) {
        if (err instanceof ApiError) throw err;

        // Tarmoq uzilishi: Google'ga qolgan joyni so'raymiz va davom ettiramiz
        const recovered = await queryResumableOffset(sessionUrl, total, contentType);
        if (recovered === null) throw new ApiError(0, uz.errors.network);
        if (recovered >= total) break; // aslida yakunlangan
        offset = recovered;
        consecutiveFailures += 1;
        if (consecutiveFailures > 10) throw new ApiError(0, uz.errors.network);
        report('uploading', offset);
      }
    }

    // ── 3-qadam: yakunlanganini backend orqali tasdiqlaymiz (brauzer javobi yo'qolgan bo'lishi mumkin) ──
    onProgress?.({ percent: 100, loaded: total, total, phase: 'finalizing' });
    const status = await apiFetch<{ status: 'completed' | 'pending'; video?: VideoUploadResponse }>(
      '/youtube/upload/session-status',
      {
        method: 'POST',
        body: JSON.stringify({ sessionUrl, fileSize: total }),
      },
      PROXY_BASE,
      60_000
    );

    if (status.status === 'completed' && status.video) return status.video;

    // Session yakunlanmagan — bu holatda foydalanuvchini qayta urinishga undaymiz
    throw new ApiError(0, uz.errors.uploadFailed);
  },
};

/**
 * Resumable sessiyada qancha bayt yuklanganini so'rash (uzilishdan keyin).
 * Google'ga bo'sh PUT yuboriladi (Content-Range: bytes asterisk-slash-TOTAL)
 * va javobda 308 + Range header qaytadi.
 *
 * @returns yuklangan bayt soni; sessiya tugagan bo'lsa total;
 *          tarmoq butunlay uzilgan bo'lsa null.
 */
async function queryResumableOffset(
  sessionUrl: string,
  total: number,
  contentType: string
): Promise<number | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(sessionUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
          'Content-Range': `bytes */${total}`,
        },
      });

      if (res.status === 308) {
        const range = res.headers.get('Range'); // "bytes=0-999999"
        if (!range) return 0;
        const last = Number(range.split('-')[1]);
        return Number.isFinite(last) ? last + 1 : 0;
      }

      // 201/200 — allaqachon tugagan
      if (res.status === 200 || res.status === 201) return total;

      // Boshqa holat — qayta urinish mazmunli emas
      return 0;
    } catch {
      // Eksponensial kutish bilan qayta urinamiz
      await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt)));
    }
  }
  return null;
}
