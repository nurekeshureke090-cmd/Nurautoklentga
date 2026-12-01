/**
 * YouTube Data API v3 — brauzer mijozi.
 *
 * Nega brauzerda? Deploydagi sayt faqat frontend (Vercel), backend alohida serverda.
 * Google YouTube Data API CORS (`Access-Control-Allow-Origin: *`) beradi, shuning uchun
 * foydalanuvchi kaliti localStorage'da saqlanib, so'rovlar to'g'ridan-to'g'ri Google'ga ketadi.
 * Kalit hech qayerga (bizning serverga) yuborilmaydi.
 *
 * Backend'dagi `youtube-insights.service.ts` bilan bir xil hisob-kitoblar (views/day,
 * outlier, engagement, health score, keyword ideas) — UI o'zgarmaydi.
 */

import type { ChannelInsight, VideoInsight, TranscriptResult } from '@/types';

const API = 'https://www.googleapis.com/youtube/v3';

export class YouTubeKeyError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'YouTubeKeyError';
  }
}

async function apiGet<T>(path: string, params: Record<string, string>, key: string): Promise<T> {
  const url = `${API}${path}?${new URLSearchParams({ ...params, key }).toString()}`;
  const res = await fetch(url);
  if (!res.ok) {
    let msg = `YouTube API ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: string; errors?: Array<{ reason?: string }> } };
      const reason = body.error?.errors?.[0]?.reason;
      if (reason === 'keyInvalid' || reason === 'badRequest') {
        msg = 'Kalit noto‘g‘ri. Google Cloud → Credentials bo‘limida qayta tekshiring.';
      } else if (reason === 'accessNotConfigured' || reason === 'forbidden') {
        msg = 'YouTube Data API v3 loyihada yoqilmagan. Google Cloud → Library → Enable.';
      } else if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
        msg = 'Kunlik kvota tugadi (10 000 birlik). Ertaga yoki boshqa loyiha kaliti bilan urinib ko‘ring.';
      } else if (body.error?.message) {
        msg = body.error.message;
      }
    } catch {
      /* matn emas */
    }
    throw new YouTubeKeyError(msg, res.status);
  }
  return (await res.json()) as T;
}

/* ───────────────────────── helpers ───────────────────────── */

function isoToSeconds(iso: string): number {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || '');
  if (!m) return 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

function secondsToText(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}

const HOOK_PATTERNS: Array<{ label: string; test: RegExp }> = [
  { label: 'savol', test: /\?|nima uchun|qanday|nega|why|how/i },
  { label: 'raqam', test: /\d/ },
  { label: 'kuchli so‘z', test: /sir|maxfiy|hech kim|shok|dahshat|afsona|fosh|secret|nobody|shocking/i },
  { label: 'qavs/teg', test: /\[[^\]]+\]|\([^)]+\)/ },
  { label: 'vaqt oralig‘i', test: /\b(19|20)\d{2}\b|asr|yil/i },
];

const WEEKDAYS = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];

/* ───────────────────────── channel resolve ───────────────────────── */

export async function resolveChannelId(input: string, key: string): Promise<string | null> {
  const raw = input.trim();
  if (!raw) return null;
  if (/^UC[\w-]{20,}$/.test(raw)) return raw;

  const handleMatch = /@([\w.\-]+)/.exec(raw);
  const handle = handleMatch?.[1] ?? (raw.startsWith('@') ? raw.slice(1) : null);

  if (handle) {
    try {
      const data = await apiGet<{ items: Array<{ id: string }> }>('/channels', { part: 'id', forHandle: `@${handle}` }, key);
      const id = data.items?.[0]?.id;
      if (id) return id;
    } catch {
      /* keyingi urinish */
    }
  }

  // /c/... yoki /user/... shaklidagi havola
  const slug = /youtube\.com\/(?:c|user)\/([\w.\-]+)/.exec(raw)?.[1];
  try {
    const data = await apiGet<{ items: Array<{ id?: { channelId?: string } }> }>(
      '/search',
      { part: 'snippet', q: slug ?? handle ?? raw, type: 'channel', maxResults: '1' },
      key,
    );
    const id = data.items?.[0]?.id?.channelId;
    if (id) return id;
  } catch {
    /* pastda null */
  }
  return null;
}

/* ───────────────────────── insights ───────────────────────── */

interface RawVideo {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string;
  durationSec: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  tags: string[];
}

export async function fetchChannelInsight(channel: string, limit: number, key: string): Promise<ChannelInsight> {
  const channelId = await resolveChannelId(channel, key);
  if (!channelId) {
    throw new YouTubeKeyError('Kanal topilmadi. @handle, kanal ID yoki havola kiriting.', 404);
  }

  const ch = await apiGet<{
    items: Array<{
      id: string;
      snippet: { title: string; customUrl?: string; thumbnails?: { high?: { url?: string }; default?: { url?: string } } };
      statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string };
      contentDetails?: { relatedPlaylists?: { uploads?: string } };
    }>;
  }>('/channels', { part: 'snippet,statistics,contentDetails', id: channelId }, key);

  const item = ch.items?.[0];
  if (!item) throw new YouTubeKeyError('Kanal topilmadi.', 404);

  // Oxirgi videolar (uploads playlist — 1 birlik)
  const uploads = item.contentDetails?.relatedPlaylists?.uploads;
  const ids: string[] = [];
  if (uploads) {
    const pl = await apiGet<{ items: Array<{ contentDetails?: { videoId?: string } }> }>(
      '/playlistItems',
      { part: 'contentDetails', playlistId: uploads, maxResults: String(Math.min(limit, 50)) },
      key,
    );
    for (const it of pl.items ?? []) {
      const id = it.contentDetails?.videoId;
      if (id) ids.push(id);
    }
  }
  if (!ids.length) throw new YouTubeKeyError('Kanaldagi videolar topilmadi.', 404);

  // Video statistikasi (50 tagacha bir so'rovda — 1 birlik)
  const vids = await apiGet<{
    items: Array<{
      id: string;
      snippet: {
        title: string;
        description?: string;
        publishedAt?: string;
        tags?: string[];
        thumbnails?: { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } };
      };
      contentDetails?: { duration?: string };
      statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    }>;
  }>('/videos', { part: 'snippet,contentDetails,statistics', id: ids.slice(0, 50).join(',') }, key);

  const videos: RawVideo[] = (vids.items ?? []).map((v) => ({
    id: v.id,
    title: v.snippet.title,
    description: v.snippet.description ?? '',
    thumbnail: v.snippet.thumbnails?.high?.url ?? v.snippet.thumbnails?.medium?.url ?? v.snippet.thumbnails?.default?.url ?? '',
    publishedAt: v.snippet.publishedAt ?? '',
    durationSec: isoToSeconds(v.contentDetails?.duration ?? ''),
    viewCount: Number(v.statistics?.viewCount ?? 0),
    likeCount: Number(v.statistics?.likeCount ?? 0),
    commentCount: Number(v.statistics?.commentCount ?? 0),
    tags: v.snippet.tags ?? [],
  }));

  return assemble({
    channelId,
    channelName: item.snippet.title,
    handle: item.snippet.customUrl ?? null,
    thumbnail: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.default?.url ?? null,
    subscriberCount: Number(item.statistics.subscriberCount ?? 0),
    videoCount: Number(item.statistics.videoCount ?? 0),
    totalViews: Number(item.statistics.viewCount ?? 0),
    videos,
  });
}

function assemble(params: {
  channelId: string;
  channelName: string;
  handle: string | null;
  thumbnail: string | null;
  subscriberCount: number;
  videoCount: number;
  totalViews: number;
  videos: RawVideo[];
}): ChannelInsight {
  const { videos, subscriberCount } = params;
  const medViews = median(videos.map((v) => v.viewCount));
  const now = Date.now();

  const insights: VideoInsight[] = videos.map((v) => {
    const days = Math.max(1, Math.round((now - new Date(v.publishedAt || now).getTime()) / 86_400_000));
    const outlier = medViews > 0 ? Number((v.viewCount / medViews).toFixed(2)) : 0;
    const engagement = v.viewCount > 0 ? (v.likeCount / v.viewCount) * 100 : 0;
    const flags: string[] = [];
    if (outlier >= 3) flags.push('outlier');
    if (engagement >= 4) flags.push('yuqori engagement');
    if (v.commentCount / Math.max(v.viewCount, 1) > 0.004) flags.push('faol izohlar');
    if (v.durationSec > 0 && v.durationSec < 60) flags.push('short');
    if (v.durationSec >= 900) flags.push('uzun format');

    return {
      id: v.id,
      title: v.title,
      description: v.description,
      thumbnail: v.thumbnail,
      publishedAt: v.publishedAt,
      durationSec: v.durationSec,
      durationText: secondsToText(v.durationSec),
      viewCount: v.viewCount,
      likeCount: v.likeCount,
      commentCount: v.commentCount,
      viewsPerDay: Math.round(v.viewCount / days),
      viewsToSubs: subscriberCount > 0 ? Number(((v.viewCount / subscriberCount) * 100).toFixed(1)) : null,
      outlier,
      tags: v.tags,
      titleHooks: HOOK_PATTERNS.filter((h) => h.test.test(v.title)).map((h) => h.label),
      flags,
      url: `https://youtube.com/watch?v=${v.id}`,
    };
  });

  // Yuklash ritmi
  const months = new Set(videos.map((v) => (v.publishedAt || '').slice(0, 7)).filter(Boolean));
  const uploadsPerMonth = months.size > 0 ? Number((videos.length / months.size).toFixed(1)) : 0;

  // Eng yaxshi kun / soat
  const byDay = new Map<string, number[]>();
  const byHour = new Map<number, number[]>();
  for (const v of videos) {
    const d = new Date(v.publishedAt);
    if (Number.isNaN(d.getTime())) continue;
    const day = WEEKDAYS[d.getUTCDay()];
    if (day) byDay.set(day, [...(byDay.get(day) ?? []), v.viewCount]);
    byHour.set(d.getUTCHours(), [...(byHour.get(d.getUTCHours()) ?? []), v.viewCount]);
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(a.length, 1);
  const bestWeekday = [...byDay.entries()].sort((a, b) => avg(b[1]) - avg(a[1]))[0]?.[0] ?? null;
  const bestHour = [...byHour.entries()].sort((a, b) => avg(b[1]) - avg(a[1]))[0]?.[0] ?? null;

  // Taglar
  const tagCount = new Map<string, number>();
  for (const v of videos) for (const t of v.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
  const topTags = [...tagCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([tag, count]) => ({ tag, count }));

  // Kalit so'z g'oyalari — sarlavhalardagi tez-tez uchraydigan 2 so'zli birikmalar
  const bigrams = new Map<string, { count: number; views: number }>();
  for (const v of videos) {
    const words = v.title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3 && !STOP.has(w));
    for (let i = 0; i < words.length - 1; i += 1) {
      const key = `${words[i]} ${words[i + 1]}`;
      const cur = bigrams.get(key) ?? { count: 0, views: 0 };
      bigrams.set(key, { count: cur.count + 1, views: cur.views + v.viewCount });
    }
  }
  const keywordIdeas = [...bigrams.entries()]
    .filter(([, s]) => s.count >= 2)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 12)
    .map(([keyword, s]) => {
      const demand = Math.min(100, Math.round((s.views / Math.max(medViews, 1)) * 10));
      const competition = Math.min(100, s.count * 12);
      return { keyword, demand, competition, score: Math.round(demand * 0.6 + (100 - competition) * 0.4) };
    })
    .sort((a, b) => b.score - a.score);

  // Health score
  const viewsList = videos.map((v) => v.viewCount);
  const averageViews = Math.round(avg(viewsList));
  const notes: string[] = [];
  let score = 50;
  if (uploadsPerMonth >= 4) {
    score += 15;
    notes.push(`Barqaror ritm: oyiga ${uploadsPerMonth} video`);
  } else notes.push('Yuklash ritmi sekin — haftada kamida 1 video tavsiya etiladi');
  const outlierCount = insights.filter((v) => v.outlier >= 3).length;
  if (outlierCount > 0) {
    score += Math.min(20, outlierCount * 5);
    notes.push(`${outlierCount} ta video kanal o‘rtachasidan 3× ko‘proq ko‘rilgan`);
  }
  const medEngagement =
    videos.filter((v) => v.viewCount > 0).reduce((acc, v) => acc + (v.likeCount / v.viewCount) * 100, 0) /
    Math.max(videos.filter((v) => v.viewCount > 0).length, 1);
  if (medEngagement >= 3) {
    score += 15;
    notes.push(`Layk darajasi yaxshi (${medEngagement.toFixed(1)}%)`);
  } else if (medEngagement > 0) {
    notes.push(`Layk darajasi past (${medEngagement.toFixed(1)}%) — sarlavha/thumbnail kuchaytirilsin`);
  }
  if (params.handle) score += 5;

  return {
    channelId: params.channelId,
    channelName: params.channelName,
    handle: params.handle,
    thumbnail: params.thumbnail,
    subscriberCount,
    videoCount: params.videoCount,
    totalViews: params.totalViews,
    averageViews,
    medianViews: medViews,
    uploadsPerMonth,
    bestWeekday,
    bestHour,
    topTags,
    keywordIdeas,
    health: { score: Math.max(5, Math.min(100, score)), notes },
    videos: insights,
    source: 'api-key',
  };
}

const STOP = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'you', 'your', 'uchun', 'bilan', 'haqida', 'yangi', 'biz',
  'uning', 'hamma', 'lekin', 'ammo', 'edi', 'bo‘ldi', 'bolgan', 'bo‘lgan', 'qanday', 'nima',
]);

/* ───────────────────────── transcript ───────────────────────── */

/**
 * Transkript: YouTube sahifasidan captions trekni olish.
 * Brauzerdan `youtube.com`ga to'g'ridan-to'g'ri CORS yo'q — ochiq matn proksisi orqali.
 */
const PROXIES: Array<(u: string) => string> = [
  (u) => `https://r.jina.ai/${u}`,
  (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`,
];

async function fetchText(url: string): Promise<string | null> {
  for (const proxy of PROXIES) {
    try {
      const res = await fetch(proxy(url));
      if (res.ok) {
        const text = await res.text();
        if (text && text.length > 500) return text;
      }
    } catch {
      /* keyingisi */
    }
  }
  return null;
}

export async function fetchTranscript(videoId: string, lang?: string): Promise<TranscriptResult> {
  const empty: TranscriptResult = {
    videoId,
    language: null,
    available: false,
    lines: [],
    text: '',
    srt: '',
    source: 'unavailable',
  };
  const html = await fetchText(`https://www.youtube.com/watch?v=${videoId}&hl=en`);
  if (!html) return empty;

  const trackMatch =
    /"captionTracks":\s*(\[[\s\S]*?\])/.exec(html)?.[1] ??
    /"playerCaptionsTracklistRenderer":\{"captionTracks":(\[[\s\S]*?\])/.exec(html)?.[1];
  if (!trackMatch) return empty;

  let tracks: Array<{ baseUrl: string; languageCode: string; kind?: string; name?: { simpleText?: string } }> = [];
  try {
    tracks = JSON.parse(trackMatch.replace(/\\u0026/g, '&').replace(/\\"/g, '"')) as typeof tracks;
  } catch {
    return empty;
  }
  if (!tracks.length) return empty;

  const pick =
    tracks.find((t) => lang && t.languageCode?.startsWith(lang.slice(0, 2))) ??
    tracks.find((t) => !t.kind || t.kind !== 'asr') ??
    tracks[0];
  if (!pick) return empty;

  const baseUrl = pick.baseUrl.replace(/\\u0026/g, '&');
  const raw = await fetchText(`${baseUrl}&fmt=json3`);
  if (!raw) return empty;

  const events =
    (JSON.parse(raw) as { events?: Array<{ tStartMs?: number; segs?: Array<{ utf8?: string }> }> }).events ?? [];
  const lines = events
    .map((e) => ({
      startSec: Math.round((e.tStartMs ?? 0) / 100) / 10,
      text: (e.segs ?? []).map((s) => s.utf8 ?? '').join('').replace(/\s+/g, ' ').trim(),
    }))
    .filter((l) => l.text);

  if (!lines.length) return empty;

  const srtTime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.round((sec - Math.floor(sec)) * 1000);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };
  const srt = lines
    .map((l, i) => `${i + 1}\n${srtTime(l.startSec)} --> ${srtTime(lines[i + 1]?.startSec ?? l.startSec + 3)}\n${l.text}\n`)
    .join('\n');

  return {
    videoId,
    language: pick.languageCode,
    available: true,
    lines,
    text: lines.map((l) => l.text).join(' '),
    srt,
    source: 'captions',
  };
}

/* ───────────────────────── key test ───────────────────────── */

export async function testYouTubeKey(key: string): Promise<{ ok: boolean; message: string }> {
  try {
    const data = await apiGet<{ items?: unknown[] }>('/videos', { part: 'snippet', chart: 'mostPopular', maxResults: '1' }, key);
    if (!data.items?.length) {
      return { ok: false, message: 'Kalit javob berdi, lekin ma’lumot bo‘sh — regionni tekshiring' };
    }
    return { ok: true, message: 'Kalit ishlayapti ✓ (YouTube Data API v3 faol)' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Tekshirishda xatolik' };
  }
}
