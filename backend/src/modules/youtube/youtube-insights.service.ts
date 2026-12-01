/**
 * YouTube Insights — vidIQ uslubidagi kanal/video tahlili.
 *
 * Manbalar:
 *  1) YouTube Data API v3 — kanal, videolar, ko'rish/layk/izoh, taglar, davomiylik.
 *     (YOUTUBE_API_KEY — serverdagi kalit; ulangan kanal tokeni ham ishlatiladi.)
 *  2) Video transkripti — youtubei.js (`timedtext`) orqali, kalit kerak emas.
 *  3) Fallback — scraping (playlist HTML) API kaliti bo'lmaganda.
 *
 * Hech qanday pullik servis (MuAPI va h.k.) ishlatilmaydi.
 */
import { logger } from '../../utils/logger.js';
import { settingsService } from '../settings/settings.service.js';

const API = 'https://www.googleapis.com/youtube/v3';

export interface VideoInsight {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string;
  durationSec: number;
  durationText: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  /** Kunlik o'rtacha ko'rish */
  viewsPerDay: number;
  /** Ko'rish → obunachi nisbati (%, kanal obunachilari bilan) */
  viewsToSubs: number | null;
  /** Kanal medianasiga nisbatan necha baravar (outlier) */
  outlier: number;
  tags: string[];
  /** Sarlavha tahlili */
  titleHooks: string[];
  /** Qisqa xulosa (masalan "yuqori engagement") */
  flags: string[];
  url: string;
}

export interface ChannelInsight {
  channelId: string;
  channelName: string;
  handle: string | null;
  thumbnail: string | null;
  subscriberCount: number;
  videoCount: number;
  totalViews: number;
  averageViews: number;
  medianViews: number;
  uploadsPerMonth: number;
  bestWeekday: string | null;
  bestHour: number | null;
  topTags: Array<{ tag: string; count: number }>;
  keywordIdeas: Array<{ keyword: string; demand: number; competition: number; score: number }>;
  health: { score: number; notes: string[] };
  videos: VideoInsight[];
  source: 'api-key' | 'oauth' | 'scrape';
}

export interface TranscriptLine {
  startSec: number;
  text: string;
}

export interface TranscriptResult {
  videoId: string;
  language: string | null;
  available: boolean;
  lines: TranscriptLine[];
  text: string;
  srt: string;
  source: 'captions' | 'unavailable';
}

/* ────────────────────────── helpers ────────────────────────── */

function isoToSeconds(iso: string): number {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || '');
  if (!m) return 0;
  return (Number(m[1] ?? 0) * 3600) + (Number(m[2] ?? 0) * 60) + Number(m[3] ?? 0);
}

function secondsToText(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}

const HOOK_PATTERNS: Array<{ label: string; test: RegExp }> = [
  { label: 'savol', test: /\?|nima uchun|qanday|nega|why|how/i },
  { label: 'raqam', test: /\d/ },
  { label: 'kuchli so\'z', test: /sir|maxfiy|hech kim|shok|dahlshat|afsona|fosh|secret|nobody|shocking/i },
  { label: 'qavs/teg', test: /\[[^\]]+\]|\([^)]+\)/ },
  { label: 'vaqt oralig\'i', test: /\b(19|20)\d{2}\b|asr|yil/i },
];

function parseTitleHooks(title: string): string[] {
  return HOOK_PATTERNS.filter((p) => p.test.test(title)).map((p) => p.label);
}

function weekdayName(dateIso: string): string | null {
  if (!dateIso) return null;
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return null;
  return ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'][d.getUTCDay()] ?? null;
}

/* ────────────────────────── service ────────────────────────── */

export class YouTubeInsightsService {
  /** Joriy so'rov uchun foydalanuvchi ID (kalitlarni shu orqali olamiz) */
  private userId: string | null = null;

  withUser(userId: string | number | null): this {
    this.userId = userId === null || userId === undefined ? null : String(userId);
    return this;
  }

  /** Kalit: foydalanuvchi sozlamasi → env (YOUTUBE_API_KEY) */
  private apiKey(): string {
    return settingsService.resolveSecret(this.userId, 'youtubeApiKey');
  }

  /** Data API bilan GET (kalit orqali) */
  private async apiGet<T>(path: string, params: Record<string, string>, token?: string): Promise<T> {
    const qs = new URLSearchParams(params).toString();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const url = `${API}${path}?${qs}${token ? '' : `&key=${this.apiKey()}`}`;
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`YouTube API ${res.status}: ${body.slice(0, 200)}`);
    }
    return (await res.json()) as T;
  }

  /**
   * Kanal ID yoki @handle yoki to'liq URL dan kanal ID topish.
   */
  async resolveChannelId(input: string): Promise<{ channelId: string; source: 'api-key' | 'scrape' } | null> {
    const raw = input.trim();
    if (!raw) return null;

    // To'g'ridan-to'g'ri UC... ID
    if (/^UC[\w-]{20,}$/.test(raw)) return { channelId: raw, source: 'api-key' };

    const handleMatch = /@([\w.\-]+)/.exec(raw);
    const handle = handleMatch?.[1] ?? (raw.startsWith('@') ? raw.slice(1) : null);

    if (this.apiKey()) {
      // handle → channel
      if (handle) {
        try {
          const data = await this.apiGet<{ items: Array<{ id: string }> }>('/channels', {
            part: 'id',
            forHandle: `@${handle}`,
          });
          const id = data.items?.[0]?.id;
          if (id) return { channelId: id, source: 'api-key' };
        } catch (err) {
          logger.warn('resolveChannelId handle lookup failed', { err: String(err) });
        }
      }
      // search orqali
      try {
        const data = await this.apiGet<{ items: Array<{ id?: { channelId?: string }; snippet?: { channelId?: string } }> }>(
          '/search',
          { part: 'snippet', q: handle ?? raw, type: 'channel', maxResults: '1' },
        );
        const id = data.items?.[0]?.id?.channelId ?? data.items?.[0]?.snippet?.channelId;
        if (id) return { channelId: id, source: 'api-key' };
      } catch (err) {
        logger.warn('resolveChannelId search failed', { err: String(err) });
      }
    }

    // Scrape fallback — /@handle sahifasidan channelId
    if (handle) {
      try {
        const res = await fetch(`https://www.youtube.com/@${handle}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NurAuto/1.0)', 'Accept-Language': 'en-US,en;q=0.9' },
        });
        const html = await res.text();
        const m = /"channelId":"(UC[\w-]{20,})"/.exec(html) ?? /channel\/(UC[\w-]{20,})/.exec(html);
        if (m?.[1]) return { channelId: m[1], source: 'scrape' };
      } catch (err) {
        logger.warn('resolveChannelId scrape failed', { err: String(err) });
      }
    }
    return null;
  }

  /** Kanal ma'lumotlari + oxirgi videolar tahlili */
  async channelInsight(input: string, limit = 20): Promise<ChannelInsight> {
    const resolved = await this.resolveChannelId(input);
    if (!resolved) throw new Error('Kanal topilmadi. Kanal ID, @handle yoki havola kiriting.');

    const channelId = resolved.channelId;

    if (this.apiKey()) {
      try {
        return await this.channelFromApi(channelId, limit, 'api-key');
      } catch (err) {
        logger.warn('channelFromApi failed, scraping', { err: String(err) });
      }
    }

    // OAuth bilan ulangan kanal bo'lsa, token orqali
    return this.channelFromApi(channelId, limit, 'oauth');
  }

  private async channelFromApi(
    channelId: string,
    limit: number,
    source: 'api-key' | 'oauth',
  ): Promise<ChannelInsight> {
    const token: string | undefined = undefined;
    if (source === 'oauth') {
      throw new Error(
        'YouTube API kaliti kiritilmagan. Sozlamalar → Ulanishlar bo\'limida "YouTube Data API v3" kalitini qo\'shing.',
      );
    }

    const ch = await this.apiGet<{
      items: Array<{
        id: string;
        snippet: { title: string; customUrl?: string; thumbnails?: { high?: { url?: string }; default?: { url?: string } } };
        statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string };
        contentDetails?: { relatedPlaylists?: { uploads?: string } };
      }>;
    }>('/channels', { part: 'snippet,statistics,contentDetails', id: channelId }, token);

    const item = ch.items?.[0];
    if (!item) throw new Error('Kanal topilmadi.');

    const uploads = item.contentDetails?.relatedPlaylists?.uploads;
    const videoIds: string[] = [];

    if (uploads) {
      const pl = await this.apiGet<{ items: Array<{ contentDetails?: { videoId?: string } }> }>(
        '/playlistItems',
        { part: 'contentDetails', playlistId: uploads, maxResults: String(Math.min(limit, 50)) },
        token,
      );
      for (const it of pl.items ?? []) {
        const id = it.contentDetails?.videoId;
        if (id) videoIds.push(id);
      }
    }

    if (videoIds.length === 0) {
      throw new Error('Kanal videolari topilmadi.');
    }

    const videos = await this.videosByIds(videoIds, token);
    const subscriberCount = Number(item.statistics.subscriberCount ?? 0);

    return this.assemble({
      channelId,
      channelName: item.snippet.title,
      handle: item.snippet.customUrl ?? null,
      thumbnail: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.default?.url ?? null,
      subscriberCount,
      videoCount: Number(item.statistics.videoCount ?? 0),
      totalViews: Number(item.statistics.viewCount ?? 0),
      videos,
      source,
    });
  }

  /** Video ID lar → to'liq statistika */
  /** Bitta video haqida asosiy ma'lumot (retention tahlili uchun) */
  async videoById(id: string): Promise<{
    id: string;
    title: string;
    publishedAt: string;
    durationSec: number;
    viewCount: number;
  }> {
    const [video] = await this.videosByIds([id]);
    if (!video) throw new Error('Video topilmadi');
    return {
      id: video.id,
      title: video.title,
      publishedAt: video.publishedAt,
      durationSec: video.durationSec,
      viewCount: video.viewCount,
    };
  }

  private async videosByIds(ids: string[], token?: string): Promise<
    Array<{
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
    }>
  > {
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
    const out: Array<{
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
    }> = [];

    for (const chunk of chunks) {
      const data = await this.apiGet<{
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
      }>('/videos', { part: 'snippet,contentDetails,statistics', id: chunk.join(',') }, token);

      for (const v of data.items ?? []) {
        out.push({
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
        });
      }
    }
    return out;
  }

  /** Xom video ro'yxatidan to'liq insight yasash */
  private assemble(params: {
    channelId: string;
    channelName: string;
    handle: string | null;
    thumbnail: string | null;
    subscriberCount: number;
    videoCount: number;
    totalViews: number;
    videos: Array<{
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
    }>;
    source: 'api-key' | 'oauth' | 'scrape';
  }): ChannelInsight {
    const { videos, subscriberCount } = params;
    const viewsList = videos.map((v) => v.viewCount);
    const medViews = median(viewsList);
    const now = Date.now();

    const insights: VideoInsight[] = videos.map((v) => {
      const days = Math.max(1, Math.round((now - new Date(v.publishedAt || now).getTime()) / 86_400_000));
      const viewsPerDay = Math.round(v.viewCount / days);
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
        viewsPerDay,
        viewsToSubs: subscriberCount > 0 ? Number(((v.viewCount / subscriberCount) * 100).toFixed(1)) : null,
        outlier,
        tags: v.tags,
        titleHooks: parseTitleHooks(v.title),
        flags,
        url: `https://youtube.com/watch?v=${v.id}`,
      };
    });

    // Yuklash ritmi
    const months = new Set(videos.map((v) => (v.publishedAt || '').slice(0, 7)).filter(Boolean));
    const uploadsPerMonth = months.size > 0 ? Number((videos.length / months.size).toFixed(1)) : 0;

    // Eng yaxshi kun/soat (ko'rish bo'yicha o'rtacha)
    const byDay = new Map<string, number[]>();
    const byHour = new Map<number, number[]>();
    for (const v of videos) {
      const day = weekdayName(v.publishedAt);
      if (day) byDay.set(day, [...(byDay.get(day) ?? []), v.viewCount]);
      const d = new Date(v.publishedAt);
      if (!Number.isNaN(d.getTime())) byHour.set(d.getUTCHours(), [...(byHour.get(d.getUTCHours()) ?? []), v.viewCount]);
    }
    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / Math.max(arr.length, 1);
    const bestWeekday = [...byDay.entries()].sort((a, b) => avg(b[1]) - avg(a[1]))[0]?.[0] ?? null;
    const bestHour = [...byHour.entries()].sort((a, b) => avg(b[1]) - avg(a[1]))[0]?.[0] ?? null;

    // Tag buluti
    const tagCount = new Map<string, number>();
    for (const v of videos) for (const t of v.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
    const topTags = [...tagCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([tag, count]) => ({ tag, count }));

    // Kalit so'z g'oyalari — sarlavhalardan
    const stop = new Set(['va', 'bu', 'the', 'and', 'for', 'with', 'bir', 'uchun', 'bilan', 'ning', 'ham', 'of', 'to', 'in']);
    const wordCount = new Map<string, number>();
    for (const v of videos) {
      for (const w of v.title.toLowerCase().split(/[^\p{L}\p{N}']+/u)) {
        if (w.length < 4 || stop.has(w)) continue;
        wordCount.set(w, (wordCount.get(w) ?? 0) + 1);
      }
    }
    const keywordIdeas = [...wordCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([keyword, count]) => {
        const demand = Math.min(100, Math.round((count / Math.max(videos.length, 1)) * 100 + 30));
        const competition = Math.min(100, Math.round((count / Math.max(videos.length, 1)) * 100));
        return { keyword, demand, competition, score: Math.round(demand * 0.6 + (100 - competition) * 0.4) };
      });

    // Kanal salomatligi
    const notes: string[] = [];
    let score = 50;
    if (uploadsPerMonth >= 4) { score += 15; notes.push(`Yuklash ritmi yaxshi: ~${uploadsPerMonth} video/oy`); }
    else notes.push(`Yuklash ritmi past: ~${uploadsPerMonth} video/oy`);
    const outliers = insights.filter((v) => v.outlier >= 3).length;
    if (outliers > 0) { score += Math.min(20, outliers * 4); notes.push(`${outliers} ta outlier video (medianadan 3x+)`); }
    const shorts = insights.filter((v) => v.durationSec > 0 && v.durationSec < 60).length;
    if (shorts > 0) notes.push(`${shorts} ta Shorts aniqlandi`);
    const withTags = insights.filter((v) => v.tags.length >= 8).length;
    if (withTags < insights.length / 2) { score -= 5; notes.push('Ko\'p videolarda tag kam (8 tadan kam)'); } else { score += 5; notes.push('Taglar yaxshi to\'ldirilgan'); }
    const hooksCount = insights.filter((v) => v.titleHooks.length >= 2).length;
    if (hooksCount >= insights.length / 2) { score += 10; notes.push('Sarlavhalarda hook patternlar bor'); } else { notes.push('Sarlavhalarda hook kuchsiz'); }
    score = Math.max(0, Math.min(100, score));

    return {
      channelId: params.channelId,
      channelName: params.channelName,
      handle: params.handle,
      thumbnail: params.thumbnail,
      subscriberCount: params.subscriberCount,
      videoCount: params.videoCount,
      totalViews: params.totalViews,
      averageViews: videos.length ? Math.round(viewsList.reduce((a, b) => a + b, 0) / videos.length) : 0,
      medianViews: medViews,
      uploadsPerMonth,
      bestWeekday,
      bestHour,
      topTags,
      keywordIdeas,
      health: { score, notes },
      videos: insights,
      source: params.source,
    };
  }

  /* ────────────────────────── transcript ────────────────────────── */

  /**
   * Video transkripti (subtitr) — YouTube `timedtext` dan, kalit/dependency kerak emas.
   * 1) watch sahifasidan `captionTracks` topiladi
   * 2) eng mos til tanlanadi (uz → ru → en → birinchi)
   * 3) `fmt=json3` bilan yuklanadi
   * Subtitr yo'q bo'lsa `available: false` qaytadi (xato emas).
   */
  async transcript(videoId: string, lang?: string): Promise<TranscriptResult> {
    const clean = videoId.replace(/[^\w-]/g, '');
    if (!clean) {
      return { videoId: '', language: null, available: false, lines: [], text: '', srt: '', source: 'unavailable' };
    }

    try {
      const pageRes = await fetch(`https://www.youtube.com/watch?v=${clean}&hl=en`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      const html = await pageRes.text();

      const tracks = this.extractCaptionTracks(html);
      if (!tracks || tracks.length === 0) {
        return { videoId: clean, language: null, available: false, lines: [], text: '', srt: '', source: 'unavailable' };
      }

      const preferred = this.pickTrack(tracks, lang);
      if (!preferred) {
        return { videoId: clean, language: null, available: false, lines: [], text: '', srt: '', source: 'unavailable' };
      }

      const url = `${preferred.baseUrl.replace(/\\u0026/g, '&')}&fmt=json3`;
      const capRes = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        },
      });
      if (!capRes.ok) {
        return { videoId: clean, language: preferred.languageCode, available: false, lines: [], text: '', srt: '', source: 'unavailable' };
      }

      const raw = await capRes.text();
      const lines = this.parseCaptionPayload(raw);
      if (lines.length === 0) {
        return { videoId: clean, language: preferred.languageCode, available: false, lines: [], text: '', srt: '', source: 'unavailable' };
      }

      const srt = lines
        .map((l, i) => {
          const start = srtTime(l.startSec);
          const next = lines[i + 1]?.startSec ?? l.startSec + 3;
          return `${i + 1}\n${start} --> ${srtTime(next)}\n${l.text}\n`;
        })
        .join('\n');

      return {
        videoId: clean,
        language: preferred.languageCode,
        available: true,
        lines,
        text: lines.map((l) => l.text).join(' '),
        srt,
        source: 'captions',
      };
    } catch (err) {
      logger.warn('transcript failed', { videoId: clean, err: String(err) });
      return { videoId: clean, language: null, available: false, lines: [], text: '', srt: '', source: 'unavailable' };
    }
  }

  /** `captionTracks` JSON massivini HTML ichidan ajratib olish */
  private extractCaptionTracks(html: string): Array<{
    baseUrl: string;
    languageCode: string;
    kind?: string;
    name?: string;
  }> {
    const idx = html.indexOf('"captionTracks"');
    if (idx === -1) return [];
    const start = html.indexOf('[', idx);
    if (start === -1) return [];

    // Qavslarni sanab, massiv oxirini topamiz
    let depth = 0;
    let end = -1;
    let inString = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) return [];

    const jsonText = html.slice(start, end + 1);
    try {
      const parsed = JSON.parse(jsonText) as Array<{
        baseUrl?: string;
        languageCode?: string;
        kind?: string;
        name?: { simpleText?: string; runs?: Array<{ text?: string }> };
      }>;
      return parsed
        .filter((t) => typeof t?.baseUrl === 'string')
        .map((t) => ({
          baseUrl: t.baseUrl as string,
          languageCode: t.languageCode ?? 'en',
          kind: t.kind,
          name: t.name?.simpleText ?? t.name?.runs?.map((r) => r.text ?? '').join(''),
        }));
    } catch {
      return [];
    }
  }

  /** Tilga mos track tanlash: so'ralgan → o'zbek → rus → ingliz → qo'lda yozilgan → birinchi */
  private pickTrack<T extends { languageCode: string; kind?: string }>(tracks: T[], lang?: string): T | null {
    const want = (lang ?? '').toLowerCase();
    const byCode = (code: string) => tracks.find((t) => t.languageCode.toLowerCase().startsWith(code));
    const manualOnly = (t: T) => t.kind !== 'asr';

    if (want) {
      const exact = tracks.find((t) => t.languageCode.toLowerCase() === want);
      if (exact) return exact;
      const loose = byCode(want.slice(0, 2));
      if (loose) return loose;
    }
    return (
      byCode('uz') ??
      tracks.find((t) => t.languageCode.toLowerCase().startsWith('uz') && manualOnly(t)) ??
      byCode('ru') ??
      byCode('en') ??
      tracks.find(manualOnly) ??
      tracks[0] ??
      null
    );
  }

  /** `fmt=json3` yoki XML javobini satrlarga aylantirish */
  private parseCaptionPayload(raw: string): TranscriptLine[] {
    const lines: TranscriptLine[] = [];

    // JSON3
    try {
      const data = JSON.parse(raw) as { events?: Array<{ tStartMs?: number; segs?: Array<{ utf8?: string }> }> };
      if (Array.isArray(data?.events)) {
        for (const ev of data.events) {
          const text = (ev.segs ?? [])
            .map((s) => s.utf8 ?? '')
            .join('')
            .replace(/\s+/g, ' ')
            .trim();
          if (!text) continue;
          lines.push({ startSec: Math.round(Number(ev.tStartMs ?? 0) / 1000), text });
        }
        return lines;
      }
    } catch {
      /* XML ga o'tamiz */
    }

    // XML (<text start="1.23">...</text>)
    const re = /<text[^>]*start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      const startSec = Math.round(Number(m[1] ?? 0));
      const text = decodeEntities(m[2] ?? '').replace(/\s+/g, ' ').trim();
      if (text) lines.push({ startSec, text });
    }
    return lines;
  }
}

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '');
}

function srtTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},000`;
}
