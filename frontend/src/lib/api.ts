import { gatewayHeaders } from '@/lib/experiential';
import { narrationOf } from '@/lib/synchronized-timeline';
import { GEMINI_STYLES, GEMINI_VOICES, bytesToDataUrl, concatWav, geminiVoiceId, geminiVoiceName, isWav, splitForGemini, styleWithDelivery, type GeminiStyle } from '@/lib/gemini-tts';
import { aiStudioBridgeMessage, aiStudioBridgeReady, aiStudioSpeak } from '@/lib/aistudio-tts';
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
import { DEMO, demoRespond, demoAudioLanguages } from './demo';
import { uz } from './translations';
import { generateBrowserIdeas } from './pollinations-ideas';
import { generateBrowserAnalysis } from './pollinations-analysis';
import { generateBrowserScript } from './pollinations-script';
import { scriptSectionPlan, previousScriptNarration, combineScriptSections, narrationQualityIssues, type ScriptSection } from './sectioned-script';
import { researchNicheId } from './research-niche';
import { fetchChannelInsight, fetchTranscript, testYouTubeKey } from '@/lib/youtube/client';
import { fetchMyChannel, fetchMyVideos, loadToken } from '@/lib/youtube/oauth';
import type {
  APIResponse,
  User,
  YouTubeChannel,
  YouTubeStats,
  YouTubeVideo,
  Niche,
  ChannelAnalysisResponse,
  ChannelInsight,
  TranscriptResult,
  TranscriptAnalysis,
  WizardScript,
  ResearchResult,
  AIAnalysisResponse,
  VideoIdeasResponse,
  Script,
  Thumbnail,
  AudioLanguages,
  AudioLanguageCode,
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
  RadarResult,
} from '@/types';

/**
 * YouTube kaliti: Sozlamalar (`nurauto_settings_v1`) → apiKeys.youtubeApiKey.
 * Kalit faqat brauzerda qoladi; YouTube'ga to'g'ridan-to'g'ri yuboriladi.
 */
/** YouTube "ulangan" holati (backend bo'lmasa ham saqlanadi) */
const YT_CONNECTED_KEY = 'nurauto_youtube_connected';

export function isYouTubeConnected(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(YT_CONNECTED_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setYouTubeConnected(connected: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(YT_CONNECTED_KEY, connected ? '1' : '0');
    window.dispatchEvent?.(new Event('nurauto-youtube-change'));
  } catch {}
}

export function getStoredYouTubeKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem('nurauto_settings_v1');
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { apiKeys?: { youtubeApiKey?: string } };
    return (parsed.apiKeys?.youtubeApiKey ?? '').trim();
  } catch {
    return '';
  }
}

const RAW_API_URL = process.env.NEXT_PUBLIC_API_URL;
/**
 * Production (Vercel): backend shu Next ilovaning ichida (`api/[...path].ts`) ishlaydi,
 * shuning uchun manzil nisbiy — `/backend`. Bu CORS va domen muammosini yo'q qiladi.
 */
const API_BASE = RAW_API_URL && RAW_API_URL.trim() ? RAW_API_URL.trim().replace(/\/$/, '') : '/backend';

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
const IS_LOCAL_API = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(API_BASE);

/**
 * Bir domenda ishlash (Vercel): frontend va backend bitta manzilda.
 * `NEXT_PUBLIC_API_URL` bo'sh bo'lsa proksi yo'llari ishlatiladi:
 *   /backend/*      → Next rewrite → /api/* (Express funksiyasi, prefikssiz)
 *   /backend/api/*  → Express ildizi (eski `/api/` proksi yo'llari uchun)
 * Shu tufayli CORS ham, domen sozlash ham kerak emas.
 */
const SAME_ORIGIN = IS_LOCAL_API === false && /^\/(?!\/)/.test(API_BASE);

/** Backend ildizi (Express: /auth, /youtube, /settings … — prefikssiz) */
export const BACKEND_BASE = SAME_ORIGIN ? '' : API_BASE.replace(/\/$/, '');

/** Express yo'llari: bir domenda `/backend`, aks holda backend ildizi */
export const EXPRESS_BASE = SAME_ORIGIN ? '/backend' : BACKEND_BASE;

/** `/api` proksisi faqat eski nginx domenida kerak (domen + oddiy nginx).
 *  Bir domenda (Vercel) `PROXY_BASE` = `/backend` — u to'g'ridan-to'g'ri Express ildiziga boradi. */
const PROXY_BASE = SAME_ORIGIN ? '/backend' : `${BACKEND_BASE}/api`;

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

// AI requests can approach the serverless deadline; leave time to receive its error response.
const AI_REQUEST_TIMEOUT = 68_000;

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
    ...(['/ai/analyze', '/ai/horror-text', '/ai/experiential/models', '/ai/experiential/upload-metadata', '/video-ideas/generate', '/video-ideas/competitor', '/script/generate', '/script/wizard', '/thumbnail/generate'].includes(endpoint) ? gatewayHeaders(endpoint !== '/ai/experiential/models') : {}),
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
  const onAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener('abort', onAbort, { once: true });
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${base}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
      credentials: 'include', // for httpOnly cookies (refresh token)
    });

    // Only the site's authentication middleware may trigger an auth retry.
    // A provider's 401 is not a site logout and must not replay an AI request.
    if (response.status === 401 && endpoint !== '/auth/refresh') {
      const body = await response.clone().json().catch(() => null) as { message?: string } | null;
      const siteAuth = /^(?:No token provided|Invalid or expired token|Authentication required|User not found)$/i.test(body?.message ?? '');
      if (!siteAuth) throw new ApiError(403, body?.message || 'Tashqi xizmat ruxsat bermadi.');
      if (allowAuthRetry) {
        const refreshed = await tryRefreshToken();
        const renewedGuest = !refreshed && isGuestToken(token) ? await renewGuestToken(token) : false;
        if (refreshed || renewedGuest) return apiFetch<T>(endpoint, options, base, timeoutMs, false);
      }
      if (getAccessToken() === token) clearAccessToken();
      throw new ApiError(401, 'Sayt sessiyasi tugagan. Qayta kiring; saqlangan ishlaringiz o‘chirilmaydi.');
    }

    const data = await response.json().catch((error) => {
      if (controller.signal.aborted) throw error;
      return null;
    }) as APIResponse<T> | null;
    if (!data) {
      const timeout = response.status === 408 || response.status === 504;
      throw new ApiError(response.status, timeout ? 'Xizmat vaqtida javob bermadi. So‘rov bajarilgan va xarajat bo‘lgan bo‘lishi mumkin; qayta urinishdan oldin xizmat hisobini tekshiring.' : 'Server yaroqli javob qaytarmadi.');
    }

    if (!response.ok || !data.success) {
      throw new ApiError(response.status, data.message ?? 'Request failed', data);
    }

    return data.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(408, 'So‘rov vaqtida javob kelmadi. U xizmatda bajarilgan va xarajat bo‘lgan bo‘lishi mumkin; qayta urinishdan oldin hisob tarixini tekshiring.');
    }
    throw new ApiError(0, 'Network error. Please check your connection.');
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

// JWT decoding identifies only the prior session type; server authorization is
// still authoritative and guest re-entry works only when the server enables it.
function isGuestToken(token: string | null): boolean {
  try {
    if (!token) return false;
    const part = token.split('.')[1];
    if (!part) return false;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json).googleId === 'guest-user';
  } catch { return false; }
}
let guestRenewal: Promise<boolean> | null = null;
async function renewGuestToken(previous: string | null): Promise<boolean> {
  if (!guestRenewal) guestRenewal = (async () => {
    if (getAccessToken() !== previous) return false;
    const next = await authApi.guestLogin();
    if (!next || getAccessToken() !== previous) return false;
    setAccessToken(next); return true;
  })().finally(() => { guestRenewal = null; });
  return guestRenewal;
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
   * Server imkoniyatlari: qaysi kirish usullari yoqilgan, qaysi kalitlar bor.
   * Login sahifasi shunga qarab Google tugmasini ko'rsatadi yoki yashiradi.
   */
  async capabilities(): Promise<{
    guestMode: boolean;
    googleLogin: boolean;
    /** Serverda GOOGLE_CLIENT_ID bor — YouTube'ni server orqali ulash mumkin */
    googleOAuth: boolean;
    /** Serverda GOOGLE_CLIENT_SECRET bor — token almashish ishlaydi */
    youtubeServerOAuth: boolean;
  } | null> {
    try {
      const res = await fetch(`${EXPRESS_BASE}/capabilities`, { credentials: 'include' });
      if (!res.ok) return null;
      const json = await res.json();
      const d = json?.data ?? {};
      return {
        guestMode: Boolean(d.guestMode),
        googleLogin: Boolean(d.googleLogin ?? d.googleOAuth),
        googleOAuth: Boolean(d.googleOAuth),
        youtubeServerOAuth: Boolean(d.youtubeServerOAuth),
      };
    } catch {
      return null;
    }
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

  /**
   * Yuklangan videoga oblojka qo'yish.
   *
   * Oblojka qo'yilmasligi video yuklanishini bekor qilmaydi (masalan kanal
   * tasdiqlanmagan bo'lsa Google rad etadi), shuning uchun xato tashlamaydi —
   * natijani qaytaradi va chaqiruvchi foydalanuvchiga aytadi.
   */
  async setThumbnail(
    videoId: string,
    imageUrl: string,
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await fetch(`${PROXY_BASE}/youtube/thumbnail`, {
        method: 'POST',
        credentials: 'include',
        headers: (() => {
          const h: Record<string, string> = { 'Content-Type': 'application/json' };
          const token = getAccessToken();
          if (token) h['Authorization'] = `Bearer ${token}`;
          return h;
        })(),
        body: JSON.stringify({ videoId, ...(imageUrl.startsWith('data:image/') ? { imageBase64: imageUrl } : { imageUrl }) }),
      });
      const json = await res.json().catch(() => null);
      return {
        success: Boolean(json?.success),
        message: json?.message,
      };
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Oblojka yuborilmadi',
      };
    }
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

  /**
   * YouTube uzish. Backend bo'lmasa ham ishlaydi: serverga urinib ko'ramiz (best-effort),
   * so'ng mahalliy holat tozalanadi — sahifa "ulanmagan" rejimga qaytadi.
   */
  async disconnect(): Promise<void> {
    try {
      await apiFetch('/youtube/disconnect', { method: 'POST' });
    } catch {
      /* backend yo'q — lokal uzish yetarli */
    } finally {
      setYouTubeConnected(false);
    }
  },

  /** POST /youtube/analyze-channel — kanal statistikasi asosida AI yo'nalish tavsiyasi */
  async analyzeChannel(): Promise<ChannelAnalysisResponse> {
    const token = isYouTubeConnected() ? loadToken() : null;
    if (token) {
      // Google tokeni serverga yuborilmaydi: kanal statistikasi brauzerda olinadi.
      const channel = await fetchMyChannel(token.accessToken);
      const videos = await fetchMyVideos(token.accessToken, channel.channelId, 20);
      return apiFetch<ChannelAnalysisResponse>('/youtube/analyze-channel', {
        method: 'POST',
        body: JSON.stringify({
          browserChannel: {
            channelName: channel.channelName,
            subscriberCount: channel.subscriberCount,
            videos: videos.map(({ title, viewCount, likeCount, commentCount, duration, publishedAt }) => ({
              title, viewCount, likeCount, commentCount, duration, publishedAt,
            })),
          },
        }),
      }, API_BASE, 180_000);
    }
    // Server OAuth bilan ulangan eski hisoblar ham avvalgidek ishlaydi.
    return apiFetch<ChannelAnalysisResponse>('/youtube/analyze-channel', { method: 'POST' }, API_BASE, 180_000);
  },

  /**
   * Kanal tahlili (ID / @handle / havola).
   * Kalit bo'lsa — brauzerdan to'g'ridan-to'g'ri YouTube Data API v3 (backend shart emas),
   * aks holda backend `/youtube/insights` (server kaliti bilan).
   */
  /**
   * Nisha radari — qizib turgan, raqobati kam mavzularni topadi.
   * seeds berilmasa kanalning o'z kalit so'zlaridan olinadi.
   */
  async radar(
    params: { seeds?: string[]; channel?: string; days?: number },
  ): Promise<RadarResult> {
    return apiFetch<RadarResult>(
      '/youtube/radar',
      { method: 'POST', body: JSON.stringify(params) },
      API_BASE,
      180_000,
    );
  },

  async insights(channel: string, limit = 20): Promise<ChannelInsight> {
    const localKey = getStoredYouTubeKey();
    if (localKey) return fetchChannelInsight(channel, limit, localKey);
    try {
      return await apiFetch<ChannelInsight>(
        '/youtube/insights',
        { method: 'POST', body: JSON.stringify({ channel, limit }) },
        API_BASE,
        120_000,
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 0 || err.status === 404 || err.status === 405)) {
        throw new ApiError(
          400,
          "YouTube API kaliti kiritilmagan. Sozlamalar → Ulanishlar → YouTube Data API v3 ga kalitni qo'ying.",
        );
      }
      throw err;
    }
  },

  /** Transkript: kalit/backend bo'lishidan qat'i nazar brauzerda olinadi */
  async transcript(videoId: string, lang?: string): Promise<TranscriptResult> {
    try {
      const result = await fetchTranscript(videoId, lang);
      if (result.available) return result;
    } catch {
      /* backendga urinib ko'ramiz */
    }
    try {
      const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
      return await apiFetch<TranscriptResult>(`/youtube/transcript/${videoId}${qs}`, {}, API_BASE, 90_000);
    } catch {
      return { videoId, language: null, available: false, lines: [], text: '', srt: '', source: 'unavailable' };
    }
  },

  /** Kalitni joyida tekshirish (Google'ga to'g'ridan-to'g'ri so'rov) */
  async testKey(key: string): Promise<{ ok: boolean; message: string }> {
    return testYouTubeKey(key);
  },

  async explainRetention(title: string, drops: Array<{from:number;to:number;lossPoints:number;excerpt:string|null}>): Promise<{verdict:string;fixes:string[]}> {
    return apiFetch('/youtube/retention-explain', {method:'POST', body:JSON.stringify({title,drops})}, API_BASE, 35_000);
  },

  /** POST /youtube/analyze-transcript — transkriptni AI bilan tahlil qilish */
  async analyzeTranscript(params: {
    videoId: string;
    title?: string;
    text?: string;
    durationSec?: number;
    lang?: string;
  }): Promise<TranscriptAnalysis> {
    return apiFetch<TranscriptAnalysis>(
      '/youtube/analyze-transcript',
      { method: 'POST', body: JSON.stringify(params) },
      API_BASE,
      180_000,
    );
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

// ===== Settings API (kalitlarni serverda shifrlab saqlash) =====
export interface ServerSecretState {
  set: boolean;
  masked: string;
}

export interface ServerSettings {
  language: 'uz' | 'ru' | 'en';
  theme: 'dark' | 'light' | 'system';
  workingFolder: string;
  licenseKey: string;
  secrets: Record<string, ServerSecretState>;
  updatedAt: string | null;
}

export const settingsApi = {
  /** GET /settings — maskalangan kalitlar */
  async get(): Promise<ServerSettings> {
    return apiFetch<ServerSettings>('/settings');
  },

  /** PUT /settings — avto-saqlash; kalitlar shifrlanadi */
  async update(patch: {
    language?: 'uz' | 'ru' | 'en';
    theme?: 'dark' | 'light' | 'system';
    workingFolder?: string;
    licenseKey?: string;
    secrets?: Partial<
      Record<'youtubeApiKey' | 'openrouterKey' | 'geminiKey' | 'groqKey' | 'flowKey' | 'veoKey' | 'voiceKey', string>
    >;
  }): Promise<ServerSettings> {
    return apiFetch<ServerSettings>('/settings', { method: 'PUT', body: JSON.stringify(patch) });
  },

  /**
   * Kalitni saqlash (Sozlamalardan). `geminiKey` — serverdagi umumiy matn kaliti:
   * Gemini bo'lsa Gemini, bo'lmasa bepul Groq ishlatiladi.
   */
  async saveAiKeys(keys: {
    geminiKey?: string;
    groqKey?: string;
    youtubeApiKey?: string;
  }): Promise<ServerSettings> {
    const secrets: Record<string, string> = {};
    for (const [k, v] of Object.entries(keys)) {
      if (typeof v === 'string') secrets[k] = v;
    }
    return apiFetch<ServerSettings>('/settings', {
      method: 'PUT',
      body: JSON.stringify({ secrets }),
    });
  },

  /** POST /settings/test/youtube — kalitni jonli tekshirish */
  async testYoutube(key: string): Promise<{ ok: boolean; message: string }> {
    // Avval kalitni saqlaymiz (test serverdagi kalitdan foydalanadi)
    await apiFetch<ServerSettings>('/settings', {
      method: 'PUT',
      body: JSON.stringify({ secrets: { youtubeApiKey: key } }),
    });
    return apiFetch<{ ok: boolean; message: string }>('/settings/test/youtube', { method: 'POST' }, API_BASE, 30_000);
  },
};

// ===== Research API =====
export const researchApi = {
  async getNiches(): Promise<Niche[]> {
    return apiFetch('/research/niches');
  },

  async analyzeNiche(niche: string, signal?: AbortSignal): Promise<ResearchResult> {
    const token = isYouTubeConnected() ? loadToken()?.accessToken : undefined;
    if (token && typeof window !== 'undefined') {
      const backend = new URL(API_BASE, window.location.origin);
      const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(backend.hostname);
      if (backend.origin !== window.location.origin || (backend.protocol !== 'https:' && !isLocal)) {
        throw new Error('Tadqiqot uchun backend sayt bilan bir domenda va xavfsiz HTTPS orqali ishlashi kerak.');
      }
    }
    return apiFetch('/research/analyze', {
      method: 'POST',
      headers: token ? { 'X-YouTube-Access-Token': token } : {},
      body: JSON.stringify({ niche: sanitizeInput(niche) }),
      signal,
    }, API_BASE, 180_000);
  },
};

// ===== AI API =====
export interface HorrorGatewayProbe {
  model:string; actualModel?:string; state:'ok'|'http'|'network'|'timeout'|'empty'|'truncated'|'invalid'; status?:number; ms:number; message:string; sample?:string; retryAfterSeconds?:number;
}
export interface HorrorGatewayCatalog { configured:string[]; preferred:string; catalog:{state:string;status?:number;models:string[];message:string} }
export const aiApi = {
  async horrorGatewayModels(signal?:AbortSignal):Promise<HorrorGatewayCatalog>{
    return apiFetch('/ai/horror-gateway/models',{method:'GET',signal},API_BASE,20000);
  },
  async horrorGatewayProbe(model:string,signal?:AbortSignal):Promise<HorrorGatewayProbe>{
    return apiFetch('/ai/horror-gateway/probe',{method:'POST',body:JSON.stringify({model}),signal},API_BASE,AI_REQUEST_TIMEOUT);
  },
  async horrorGatewayText(prompt:string,maxTokens:number,model:string,fallbacks:string[],signal?:AbortSignal):Promise<{text:string;model:string;actualModel?:string;attempts:HorrorGatewayProbe[]}>{
    return apiFetch('/ai/horror-gateway/text',{method:'POST',body:JSON.stringify({prompt,maxTokens,model,fallbacks}),signal},API_BASE,AI_REQUEST_TIMEOUT);
  },
  async horrorText(prompt: string, maxTokens: number, signal?: AbortSignal): Promise<string> {
    const result = await apiFetch<{ text: string }>('/ai/horror-text', { method: 'POST', body: JSON.stringify({ prompt, maxTokens }), signal }, API_BASE, AI_REQUEST_TIMEOUT);
    if (typeof result.text !== 'string' || !result.text.trim()) throw new Error('Server AI matn qaytarmadi.');
    return result.text;
  },
  async uploadMetadata(title: string, script: string): Promise<{title: string; description: string; tags: string[]}> { return apiFetch('/ai/experiential/upload-metadata', { method: 'POST', body: JSON.stringify({ title, script }) }); },
  async experientialModels(): Promise<{ models: string[] }> { return apiFetch('/ai/experiential/models', { method: 'GET' }); },
  async analyze(research: ResearchResult, signal?: AbortSignal): Promise<AIAnalysisResponse> {
    try {
      return await apiFetch('/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({ research }),
        signal,
      }, API_BASE, AI_REQUEST_TIMEOUT);
    } catch (error) {
      if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      const data = error instanceof ApiError ? error.data as { code?: string } | undefined : undefined;
      if (data?.code !== 'POLLINATIONS_ANALYSIS_FALLBACK') throw error;
      return generateBrowserAnalysis(research, signal);
    }
  },
};

// ===== Video Ideas API =====
export const videoIdeasApi = {
  async competitor(input: { videos: { title:string; channel:string; views:number; relativeToChannelSampleMedian:number | null }[]; analysis:string; retry:boolean }): Promise<unknown> {
    return apiFetch('/video-ideas/competitor', { method:'POST', body:JSON.stringify(input) }, API_BASE, AI_REQUEST_TIMEOUT);
  },
  async generate(
    research: ResearchResult,
    analysis: AIAnalysisResponse['analysis']
  ): Promise<VideoIdeasResponse> {
    try {
      return await apiFetch('/video-ideas/generate', {
        method: 'POST',
        body: JSON.stringify({ research, analysis }),
      }, API_BASE, AI_REQUEST_TIMEOUT);
    } catch (error) {
      // A browser connection uses a separate IP from the serverless backend.
      // Never bypass authentication, validation or explicitly disabled AI.
      const data = error instanceof ApiError ? error.data as { code?: string } | undefined : undefined;
      if (data?.code !== 'POLLINATIONS_UNAVAILABLE') throw error;
      const ideas = await generateBrowserIdeas(research, analysis);
      return apiFetch('/video-ideas/score', {
        method: 'POST', body: JSON.stringify({ research, analysis, ideas }),
      });
    }
  },
};

// ===== Script API =====
export const scriptApi = {
  async generate(
    idea: VideoIdeasResponse['ideas'][0],
    research: ResearchResult,
    analysis: AIAnalysisResponse['analysis'],
    durationMinutes?: number,
    language?: AudioLanguageCode,
    options?: { resumeSections?: Script[]; onSection?: (sections: Script[]) => Promise<void>; onProgress?: (done: number, total: number) => void; onQualityRetry?: (issues: string[]) => boolean | Promise<boolean> },
  ): Promise<{ script: Script }> {
    const generateOne = async (minutes?: number, section?: ScriptSection, qualityRepair = false): Promise<Script> => {
      try {
        const result = await apiFetch<{ script: Script }>('/script/generate', {
          method: 'POST', body: JSON.stringify({ idea, research, analysis, ...(minutes ? { durationMinutes: minutes } : {}), ...(language ? { language } : {}), ...(section ? { section } : {}), ...(qualityRepair ? { qualityRepair: true } : {}) }),
        }, API_BASE, AI_REQUEST_TIMEOUT);
        return result.script;
      } catch (error) {
        const data = error instanceof ApiError ? error.data as { code?: string } | undefined : undefined;
        if (data?.code !== 'POLLINATIONS_SCRIPT_FALLBACK') throw error;
        const narration = await generateBrowserScript(idea, research, analysis, minutes, language, section, qualityRepair);
        const result = await apiFetch<{ script: Script }>('/script/prepare', {
          method: 'POST', body: JSON.stringify({ idea, research, analysis, narration }),
        });
        return result.script;
      }
    };
    // Retry only a completed but mechanically rejected response, and only with
    // explicit consent. Never replay timeouts, provider errors, or accepted sections.
    const generateChecked = async (minutes?: number, section?: ScriptSection): Promise<Script> => {
      const check = (script: Script) => (research.wikipedia || research.wikinews || researchNicheId(research.niche) === 'vault_verse')
        ? narrationQualityIssues(script.structure.map(p => p.audio).join(' '), section?.previousNarration ?? '') : [];
      let script = await generateOne(minutes, section);
      let issues = check(script);
      if (issues.length && options?.onQualityRetry && await options.onQualityRetry(issues)) {
        script = await generateOne(minutes, section, true);
        issues = check(script);
      }
      if (issues.length) throw new Error(`${issues.join(' ')} Matn ovozga yuborilmadi.`);
      return script;
    };
    const plan = scriptSectionPlan(durationMinutes, research.niche);
    if (!plan.length) return { script: await generateChecked(durationMinutes) };
    const sections = [...(options?.resumeSections ?? [])];
    if (sections.length > plan.length || sections.some(s => !s?.structure?.some(p => p.audio?.trim()))) throw new Error('Saqlangan ssenariy qismlari yaroqsiz.');
    for (let i = sections.length; i < plan.length; i++) {
      options?.onProgress?.(i, plan.length);
      try {
        const previousWords = sections.reduce((sum, script) => sum + script.structure.reduce((n, p) => n + p.audio.trim().split(/\s+/).filter(Boolean).length, 0), 0);
        const rate = researchNicheId(research.niche) === 'vault_verse' ? 120 : 156;
        const remainingTarget = Math.round((durationMinutes! * rate - previousWords) / (plan.length - i));
        const targetWords = Math.max(80, Math.min(900, remainingTarget));
        const next = await generateChecked(plan[i]!.minutes, {
          index: i + 1, count: plan.length, totalMinutes: durationMinutes!,
          targetWords, previousNarration: previousScriptNarration(sections),
        });
        sections.push(next);
        await options?.onSection?.([...sections]);
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Xizmat javob bermadi.';
        throw new Error(`${i + 1}/${plan.length}-qism tayyorlanmadi: ${detail} ${options?.onSection ? 'Oldingi saqlangan qismlar saqlanadi.' : 'Tayyorlangan qismlar bu rejimda saqlanmagan.'}`);
      }
    }
    options?.onProgress?.(plan.length, plan.length);
    const wpm = researchNicheId(research.niche) === 'vault_verse' ? 120 : 156;
    return { script: combineScriptSections(idea.title, sections, wpm) };
  },

  /**
   * POST /script/wizard — loyiha ustasi uchun to'liq ovoz matni.
   * Matnni AI yozadi (browserda qolip yig'ilmaydi).
   */
  async wizard(params: {
    topic: string;
    genre?: string;
    durationMinutes?: number;
    language?: string;
    styles?: string[];
    format?: string;
    channelSummary?: string | null;
    bestTopics?: string[];
    mode?: 'analyze' | 'auto';
  }): Promise<WizardScript> {
    return apiFetch<WizardScript>('/script/wizard', {
      method: 'POST',
      body: JSON.stringify(params),
    }, API_BASE, 180_000);
  },
};

// ===== Thumbnail API =====
export const thumbnailApi = {
  async generate(
    idea: VideoIdeasResponse['ideas'][0],
    research: ResearchResult,
    analysis: AIAnalysisResponse['analysis'],
    signal?: AbortSignal
  ): Promise<{ thumbnail: Thumbnail }> {
    return apiFetch('/thumbnail/generate', {
      method: 'POST',
      body: JSON.stringify({ idea, research, analysis }),
      signal,
    }, API_BASE, AI_REQUEST_TIMEOUT);
  },
};

// ===== Audio (voiceover) API =====
// EVERY voice on the site (Studio, Ovoz sahifasi, Roblox, every niche) is made on
// Google AI Studio (aistudio.google.com/generate-speech) by the Chrome extension,
// the same way Flow images are made: no API key and no other TTS engine.
// Old saved Edge voice ids are mapped to an AI Studio voice of the same gender.

const GEMINI_DEMO: Record<string, string> = {
  uz: "Salom! Men Google AI Studio ovoziman. Ssenariyingizni tirik odamdek, tabiiy ohangda o'qib beraman.",
  en: 'Hey! This is the Google AI Studio voice. I read your script like a real person, with natural pacing and emotion.',
  ru: 'Привет! Это голос Google AI Studio. Я прочитаю ваш сценарий как живой человек, естественно и с эмоциями.',
  es: '¡Hola! Esta es la voz de Google AI Studio. Leo tu guion como una persona real, con ritmo y emoción naturales.',
};

/** Only AI Studio voices, in every language (Gemini voices speak all of them). */
export function aiStudioLanguages(base: AudioLanguages = demoAudioLanguages): AudioLanguages {
  const out = {} as AudioLanguages;
  for (const code of Object.keys(base) as Array<keyof AudioLanguages>) {
    const lang = base[code];
    if (!lang) continue;
    out[code] = {
      ...lang,
      voices: GEMINI_VOICES.map((v) => ({
        id: geminiVoiceId(v.name),
        name: `${v.name} · Google AI Studio`,
        gender: v.gender,
        description: `Google AI Studio, ${v.tone.toLowerCase()} — tirik odamdek tabiiy ovoz (Chrome kengaytmasi orqali, kalitsiz)`,
      })),
    };
  }
  return out;
}

/** Map any saved voice id (old Edge ids too) to an AI Studio voice id. */
export function toAiStudioVoiceId(voice: string): string {
  return geminiVoiceId(geminiVoiceName(voice));
}

function requireAiStudio(): void {
  if (!aiStudioBridgeReady()) throw new ApiError(400, aiStudioBridgeMessage());
}

type SpeechStyle = GeminiStyle | string;

function resolveStyle(style: SpeechStyle | undefined, settings?: Partial<VoiceSettings>): string {
  const base = (GEMINI_STYLES as Record<string, string>)[style ?? 'narrator'] ?? style ?? GEMINI_STYLES.narrator;
  return styleWithDelivery(base, settings);
}

function joinAudio(chunks: Uint8Array[], mime: string): { audioUrl: string; chunkUrls: string[]; size: number } {
  const merged = chunks.length === 1 ? chunks[0]! : chunks.every(isWav) ? concatWav(chunks) : null;
  const chunkUrls = chunks.map((c) => bytesToDataUrl(c, mime));
  return { audioUrl: merged ? bytesToDataUrl(merged, mime) : chunkUrls[0]!, chunkUrls, size: chunks.reduce((n, c) => n + c.length, 0) };
}

export const audioApi = {
  /** AI Studio voices grouped by language (uz, en, ru, es). */
  async getLanguages(): Promise<AudioLanguages> {
    return aiStudioLanguages();
  },

  /** Short sample of one AI Studio voice. */
  async generateDemo(
    voice: string,
    language: AudioLanguageCode = 'uz',
    text?: string,
    settings?: Partial<VoiceSettings>,
    style?: SpeechStyle,
  ): Promise<DemoAudio> {
    requireAiStudio();
    const sample = (text?.trim() ? sanitizeInput(text) : '') || GEMINI_DEMO[language] || GEMINI_DEMO.en || 'Hello!';
    try {
      const [a] = await aiStudioSpeak([{ id: 'demo', text: sample }], { voice: geminiVoiceName(voice), style: resolveStyle(style, settings) });
      if (!a) throw new Error('AI Studio ovoz qaytarmadi.');
      const mime = a.mimeType || 'audio/wav';
      return { filePath: `tts-demo-${voice}.wav`, audioUrl: bytesToDataUrl(a.bytes, mime), size: a.bytes.length, chunks: 1, engine: 'google-ai-studio' };
    } catch (e) {
      throw new ApiError(500, e instanceof Error ? e.message : 'Google AI Studio ovozi ishlamadi.');
    }
  },

  /**
   * Whole script voiceover on AI Studio in ONE extension job (the AI Studio tab
   * opens once and reads every part in order). Each finished part is handed to
   * onPart right away, so a stopped job can resume from the saved parts.
   */
  async generateVoiceover(
    script: Script,
    settings: VoiceSettings,
    onProgress?: (done: number, total: number) => void,
    options?: {
      resumeParts?: VoiceoverResponse['parts'];
      onPart?: (part: VoiceoverResponse['parts'][number]) => void | Promise<void>;
      /** Niche speaking style (see geminiStyleForNiche); default = human YouTube narrator. */
      style?: SpeechStyle;
      onStatus?: (message: string) => void;
    }
  ): Promise<VoiceoverResponse> {
    const eligible = (script.structure ?? []).filter((p) => narrationOf(p).length > 0);
    const voiceName = geminiVoiceName(settings.voice);
    const voiceId = geminiVoiceId(voiceName);
    const style = resolveStyle(options?.style, settings);

    const byPart = new Map<number, VoiceoverResponse['parts'][number]>();
    const todo: Array<{ part: number; text: string; pieces: string[] }> = [];
    for (const item of eligible) {
      const narration = narrationOf(item);
      const saved = options?.resumeParts?.find((p) => p.part === item.part && p.text === narration && (p.voice === settings.voice || p.voice === voiceId) && p.language === settings.language && p.audioUrl && p.engine === 'google-ai-studio');
      if (saved) byPart.set(item.part, saved);
      else todo.push({ part: item.part, text: narration, pieces: splitForGemini(narration) });
    }

    onProgress?.(byPart.size, eligible.length);

    if (todo.length) {
      requireAiStudio();
      const items = todo.flatMap((t) => t.pieces.map((text, i) => ({ id: `${t.part}-${i}`, text })));
      const got = new Map<string, { bytes: Uint8Array; mimeType: string }>();
      let chain: Promise<void> = Promise.resolve();
      let saveError: unknown = null;
      const stop = new AbortController();
      const finishPart = (t: (typeof todo)[number]) => {
        const audios = t.pieces.map((_, i) => got.get(`${t.part}-${i}`));
        if (audios.some((a) => !a) || byPart.has(t.part)) return;
        const mime = audios[0]!.mimeType || 'audio/wav';
        const joined = joinAudio(audios.map((a) => a!.bytes), mime);
        const partData: VoiceoverResponse['parts'][number] = {
          part: t.part, text: t.text, voice: voiceId, language: settings.language,
          audioPath: `tts-part-${t.part}.wav`, audioUrl: joined.audioUrl,
          ...(joined.chunkUrls.length > 1 ? { audioChunks: joined.chunkUrls } : {}),
          format: 'wav', size: joined.size, chunks: joined.chunkUrls.length, engine: 'google-ai-studio',
        };
        byPart.set(t.part, partData);
        onProgress?.(byPart.size, eligible.length);
        chain = chain.then(() => options?.onPart?.(partData)).then(() => undefined);
        // A failed save stops AI Studio at once; the error is rethrown below.
        chain.catch((e) => { if (!saveError) { saveError = e; stop.abort(); } });
      };
      try {
        await aiStudioSpeak(items, {
          voice: voiceName,
          style,
          signal: stop.signal,
          onProgress: (msg) => options?.onStatus?.(msg),
          onItem: (a) => {
            got.set(a.id, { bytes: a.bytes, mimeType: a.mimeType });
            const t = todo.find((x) => a.id.startsWith(`${x.part}-`) && x.pieces.some((_, i) => `${x.part}-${i}` === a.id));
            if (t) finishPart(t);
          },
        });
      } catch (e) {
        await chain.catch(() => {});
        if (saveError) throw saveError;
        throw new ApiError(500, e instanceof Error ? e.message : 'Google AI Studio ovozi ishlamadi.');
      }
      await chain.catch(() => {});
      if (saveError) throw saveError;
      const missing = todo.filter((t) => !byPart.has(t.part));
      if (missing.length) throw new ApiError(500, `AI Studio ${missing.map((t) => t.part).join(', ')}-qism ovozini qaytarmadi. Qayta bosing: tayyor qismlar saqlangan.`);
    }

    const parts = eligible.map((p) => byPart.get(p.part)!).filter(Boolean);
    return {
      parts,
      totalParts: parts.length,
      totalSize: parts.reduce((n, p) => n + (p.size ?? 0), 0),
      language: settings.language,
      generatedAt: new Date().toISOString(),
    };
  },
};

// ===== Image (visual / storyboard) API =====

export interface PromptItem {
  partNumber: number;
  shotIndex: number;
  prompt: string;
  visual: string;
  /** Shu rasm ekranda turganda o'qiladigan ovoz bo'lagi (yangi backend) */
  beatText?: string;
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
    shotsPerPart?: number,
    secondsPerShot?: number
  ): Promise<PromptsResponse> {
    return apiFetch(
      '/image/prompts',
      {
        method: 'POST',
        body: JSON.stringify({ script, research, analysis, shotsPerPart, secondsPerShot }),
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
