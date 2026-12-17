/**
 * YouTube OAuth — brauzerdan (backend'siz) ulash.
 *
 * Google "Web application" client:
 *   GOOGLE_CLIENT_ID       → https://<loyiha>.vercel.app  (origin)
 *   GOOGLE_CLIENT_SECRET   → hech qachon brauzerga tushmaydi (backend env'da qoladi)
 *
 * Bu oqim `token` (implicit) javob turini ishlatadi — kalit (secret) talab qilinmaydi:
 *   1. foydalanuvchi Google'ga yuboriladi (youtube.readonly + yt-analytics.readonly)
 *   2. qaytishda `#access_token=...` ni o'qiymiz
 *   3. kanal statistikasi Data API'dan olinadi, token localStorage'da (1 soat) saqlanadi
 *
 * To'liq backend oqimi (refresh token, yuklash) uchun `youtube.oauth.ts` (server) ishlatiladi.
 */

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const API = 'https://www.googleapis.com/youtube/v3';

export const YT_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
].join(' ');

const TOKEN_KEY = 'nurauto_yt_token';
const STATE_KEY = 'nurauto_yt_oauth_state';

export interface StoredToken {
  accessToken: string;
  expiresAt: number;
  scope: string;
}

/** Client ID — env yoki Sozlamalardan (build vaqtida NEXT_PUBLIC_GOOGLE_CLIENT_ID) */
export function googleClientId(): string {
  const envId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '').trim();
  if (envId) return envId;
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem('nurauto_settings_v1');
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { apiKeys?: { googleClientId?: string } };
    return (parsed.apiKeys?.googleClientId ?? '').trim();
  } catch {
    return '';
  }
}

/** Google Cloud'ga aynan qaysi redirect URI yozilishi kerak */
export function expectedRedirectUri(): string {
  if (typeof window === 'undefined') return 'https://<domen>/dashboard/youtube';
  return `${window.location.origin}/dashboard/youtube`;
}

export function loadToken(): StoredToken | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const token = JSON.parse(raw) as StoredToken;
    if (!token.accessToken || token.expiresAt <= Date.now()) return null;
    return token;
  } catch {
    return null;
  }
}

export function saveToken(accessToken: string, expiresInSec: number, scope: string) {
  try {
    window.localStorage.setItem(
      TOKEN_KEY,
      JSON.stringify({ accessToken, expiresAt: Date.now() + (expiresInSec - 60) * 1000, scope } satisfies StoredToken),
    );
    window.dispatchEvent?.(new Event('nurauto-youtube-change'));
  } catch {}
}

export function clearToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent?.(new Event('nurauto-youtube-change'));
  } catch {}
}

/**
 * Google rozilik oynasiga yuborish.
 * @returns true — yo'naltirish boshlandi; false — client ID yo'q
 */
export function startGoogleOAuth(clientId = googleClientId()): boolean {
  if (!clientId) return false;
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  const state = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  try {
    sessionStorage.setItem(STATE_KEY, state);
  } catch {
    throw new Error('Brauzer sessiya xotirasini ochib bo‘lmadi. Brauzer sozlamalarini tekshiring.');
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: expectedRedirectUri(),
    response_type: 'token',
    scope: YT_SCOPES,
    include_granted_scopes: 'true',
    state,
    prompt: 'consent',
  });
  window.location.href = `${AUTH_ENDPOINT}?${params.toString()}`;
  return true;
}

/** Google qaytargan xato kodini o'zbekcha tushuntirishga aylantirish */
export function oauthErrorText(code: string, description?: string | null): string {
  const hints: Record<string, string> = {
    redirect_uri_mismatch:
      'Redirect URI mos kelmadi. Google Cloud → Credentials → OAuth client → Authorized redirect URIs ga aynan shu manzilni qo‘shing: ' +
      expectedRedirectUri(),
    access_denied:
      'Google ruxsat bermadi. OAuth consent screen → Audience → Test users ro‘yxatiga o‘z Gmail manzilingizni qo‘shing.',
    invalid_client: 'Client ID noto‘g‘ri. Client ID ni qayta nusxalab qo‘ying.',
    unauthorized_client: 'Bu domen OAuth client’da ro‘yxatga olinmagan (Authorized JavaScript origins).',
    admin_policy_enforced: 'Workspace administratori ruxsatni bloklagan — shaxsiy Gmail bilan urinib ko‘ring.',
    org_internal: 'Client “Internal” turida — “External” qilib o‘zgartiring.',
    insufficient_permissions: 'Ruxsat yetarli emas — qayta ulab, barcha belgilarni tasdiqlang.',
    popup_closed_by_user: 'Oyna yopildi. Qayta urinib ko‘ring.',
    immediate_failed: 'Google hisobni aniqlay olmadi — brauzerdan chiqib, qayta kiring.',
  };
  if (hints[code]) return hints[code];
  return `Google xatosi: ${code}${description ? ` — ${description}` : ''}`;
}

/**
 * Qaytishdagi `#access_token=...` (yoki `#error=...`) ni o'qib saqlaydi, URL'ni tozalaydi.
 */
export function consumeOAuthHash(): { connected: boolean; error: string | null } {
  if (typeof window === 'undefined') return { connected: false, error: null };
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.includes('access_token') && !hash.includes('error')) return { connected: false, error: null };

  const params = new URLSearchParams(hash);
  const token = params.get('access_token');
  const error = params.get('error');
  const description = params.get('error_description');
  const expiresIn = Number(params.get('expires_in') ?? 3600);

  // URL'dan tokenni olib tashlaymiz (tarixga yozilmasin)
  window.history.replaceState({}, '', window.location.pathname + window.location.search);

  let expectedState: string | null = null;
  try {
    expectedState = sessionStorage.getItem(STATE_KEY);
    sessionStorage.removeItem(STATE_KEY);
  } catch {
    // The response cannot be trusted if session storage is unavailable.
  }
  if (!expectedState || params.get('state') !== expectedState) {
    return { connected: false, error: 'Google ulanishi tasdiqlanmadi. Qayta ulab ko‘ring.' };
  }
  if (error || !token) {
    return { connected: false, error: error ? oauthErrorText(error, description) : 'Google tokeni olinmadi. Qayta ulab ko‘ring.' };
  }
  saveToken(token, Number.isFinite(expiresIn) ? expiresIn : 3600, params.get('scope') ?? '');
  return { connected: true, error: null };
}

/* ─────────── Server oqimi (client secret faqat serverda) ─────────── */

/**
 * Backend API manzili. Bo'sh bo'lsa server oqimi o'chirilgan (faqat brauzer/token oqimi ishlaydi).
 * Client secret HECH QACHON brauzerga yozilmaydi — u faqat backend `.env` da turadi.
 */
function backendBase(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/$/, '');
  // Env yo'q → backend shu ilova ichida (`/backend` proksisi, Vercel funksiyasi).
  if (!raw) return '/backend';
  return raw;
}

export function serverFlowAvailable(): boolean {
  // Server oqimi uchun client secret backend env'da bo'lishi kerak (`GOOGLE_CLIENT_SECRET`).
  // Uni brauzerdan bilib bo'lmaydi, shuning uchun mavjudligini backend'ga so'rab aniqlaymiz.
  return Boolean(backendBase() && googleClientId());
}

/**
 * Server OAuth: Google'dan `code` qaytaradi (client secret bilan token almashadi).
 * Avval brauzer token oqimini sinab ko'ring — bu zaxira yo'l.
 */
export function startServerOAuth(): boolean {
  const base = backendBase();
  const clientId = googleClientId();
  if (!base || !clientId) return false;

  window.location.href = `${base}/youtube/connect`;
  return true;
}

/**
 * `?code=...&state=...` qaytgan bo'lsa — backend `/youtube/callback` ga uzatamiz
 * (server kodni token + refresh_token ga almashtiradi va hisobni saqlaydi).
 */
export function forwardCallbackToServer(): boolean {
  const base = backendBase();
  if (!base) return false;
  const qs = window.location.search;
  if (!qs.includes('code=')) return false;
  window.location.replace(`${base}/youtube/callback${qs}`);
  return true;
}

/* ─────────────── Data API (token bilan) ─────────────── */

async function authedGet<T>(path: string, params: Record<string, string>, token: string): Promise<T> {
  const url = `${API}${path}?${new URLSearchParams(params).toString()}`;
  let res: Response;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new Error('YouTube serveriga ulanib bo‘lmadi. Internet aloqasini tekshiring va qayta urinib ko‘ring.');
  }
  if (!res.ok) {
    let message = `YouTube API xatosi (${res.status}).`;
    try {
      const body = await res.json() as { error?: { message?: string; errors?: Array<{ reason?: string }> } };
      const reason = body.error?.errors?.[0]?.reason;
      if (reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED') {
        message = 'Google Cloud loyihangizda YouTube Data API v3 ni yoqing.';
      } else if (res.status === 401) {
        message = 'Google ruxsati muddati tugagan. Kanalni qayta ulang.';
      } else if (body.error?.message) {
        message = `YouTube API (${res.status}): ${body.error.message}`;
      }
    } catch { /* Google did not return a JSON error. */ }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export interface OAuthChannelInfo {
  channelId: string;
  channelName: string;
  channelHandle: string | null;
  thumbnail: string | null;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
}

/** "mening kanalim" — token egasining kanali */
export async function fetchMyChannel(token: string): Promise<OAuthChannelInfo> {
  const data = await authedGet<{
    items: Array<{
      id: string;
      snippet: { title: string; customUrl?: string; thumbnails?: { high?: { url?: string }; default?: { url?: string } } };
      statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string };
    }>;
  }>('/channels', { part: 'snippet,statistics', mine: 'true' }, token);

  const item = data.items?.[0];
  if (!item) throw new Error('Bu Google akkauntga YouTube kanali bog‘lanmagan.');
  return {
    channelId: item.id,
    channelName: item.snippet.title,
    channelHandle: item.snippet.customUrl?.replace(/^@/, '') ?? null,
    thumbnail: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.default?.url ?? null,
    subscriberCount: Number(item.statistics.subscriberCount ?? 0),
    viewCount: Number(item.statistics.viewCount ?? 0),
    videoCount: Number(item.statistics.videoCount ?? 0),
  };
}

/** Oxirgi videolar (token bilan) */
export async function fetchMyVideos(
  token: string,
  channelId: string,
  max = 50,
): Promise<
  Array<{
    id: string;
    title: string;
    description: string;
    thumbnail: string;
    publishedAt: string;
    viewCount: number;
    likeCount: number;
    commentCount: number;
    duration: string;
  }>
> {
  const safeMax = Math.max(1, Math.min(50, Math.floor(max) || 50));
  const search = await authedGet<{ items: Array<{ id?: { videoId?: string } }> }>(
    '/search',
    { part: 'id', channelId, order: 'date', type: 'video', maxResults: String(safeMax) },
    token,
  );
  const ids = search.items.map((i) => i.id?.videoId).filter((v): v is string => Boolean(v));
  if (!ids.length) return [];

  const vids = await authedGet<{
    items: Array<{
      id: string;
      snippet: { title: string; description?: string; publishedAt?: string; thumbnails?: { high?: { url?: string }; medium?: { url?: string } } };
      contentDetails?: { duration?: string };
      statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    }>;
  }>('/videos', { part: 'snippet,contentDetails,statistics', id: ids.join(',') }, token);

  return (vids.items ?? []).map((v) => ({
    id: v.id,
    title: v.snippet.title,
    description: v.snippet.description ?? '',
    thumbnail: v.snippet.thumbnails?.high?.url ?? v.snippet.thumbnails?.medium?.url ?? '',
    publishedAt: v.snippet.publishedAt ?? '',
    viewCount: Number(v.statistics?.viewCount ?? 0),
    likeCount: Number(v.statistics?.likeCount ?? 0),
    commentCount: Number(v.statistics?.commentCount ?? 0),
    duration: v.contentDetails?.duration ?? '',
  }));
}


/** Find a wider, deduplicated public sample using up to three channel-niche searches (max 150 videos). */
export async function fetchRelatedVideos(
  token: string,
  channelId: string,
  queries: string[],
): Promise<Array<{
  id: string; title: string; description: string; thumbnail: string; publishedAt: string;
  channelId: string; channelTitle: string; viewCount: number; likeCount: number; commentCount: number; duration: string;
}>> {
  const ids = new Set<string>();
  for (const query of queries.filter(Boolean).slice(0, 3)) {
    const found = await authedGet<{ items?: Array<{ id?: { videoId?: string } }> }>(
      '/search',
      { part: 'id', q: query.slice(0, 100), type: 'video', order: 'relevance', safeSearch: 'strict', maxResults: '50' },
      token,
    );
    for (const item of found.items ?? []) {
      if (item.id?.videoId) ids.add(item.id.videoId);
    }
  }
  const all = [...ids].slice(0, 150);
  const videos: Array<{
    id: string; title: string; description: string; thumbnail: string; publishedAt: string;
    channelId: string; channelTitle: string; viewCount: number; likeCount: number; commentCount: number; duration: string;
  }> = [];
  for (let i = 0; i < all.length; i += 50) {
    const data = await authedGet<{ items?: Array<{
      id: string;
      snippet: { title: string; description?: string; publishedAt?: string; channelId?: string; channelTitle?: string; thumbnails?: { high?: { url?: string }; medium?: { url?: string } } };
      contentDetails?: { duration?: string };
      statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    }> }>('/videos', { part: 'snippet,contentDetails,statistics', id: all.slice(i, i + 50).join(',') }, token);
    for (const v of data.items ?? []) {
      if (!v.id || !v.snippet.channelId || v.snippet.channelId === channelId) continue;
      videos.push({
        id: v.id, title: v.snippet.title ?? '', description: v.snippet.description ?? '',
        thumbnail: v.snippet.thumbnails?.high?.url ?? v.snippet.thumbnails?.medium?.url ?? '',
        publishedAt: v.snippet.publishedAt ?? '', channelId: v.snippet.channelId,
        channelTitle: v.snippet.channelTitle ?? '', viewCount: Number(v.statistics?.viewCount ?? 0),
        likeCount: Number(v.statistics?.likeCount ?? 0), commentCount: Number(v.statistics?.commentCount ?? 0),
        duration: v.contentDetails?.duration ?? '',
      });
    }
  }
  return videos.sort((a, b) => b.viewCount - a.viewCount);
}
