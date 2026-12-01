/**
 * Nisha radari — YouTube'da qizib turgan mavzularni topadi.
 *
 * Maqsad: mijoz raqobat kam paytida mavzuga kirib ulgurishi. Shuning uchun
 * oddiy "ko'p ko'rilgan" emas, IMKONIYAT qidiriladi:
 *
 *   kichik kanal + juda tez o'sayotgan video = mavzu qiziq, kanal emas
 *
 * Katta kanalning million ko'rishli videosi foydasiz signal — u obunachilari
 * tufayli o'sgan. Kichik kanalning tez o'sayotgan videosi esa mavzuning
 * o'zi tortayotganini bildiradi, ya'ni yangi kirgan ham ulgurishi mumkin.
 */

import { logger } from '../../utils/logger.js';
import { pollinationsText } from '../ai/gemini.client.js';

export interface RadarVideo {
  videoId: string;
  title: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  /** Chiqqaniga necha soat bo'ldi */
  ageHours: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  /** Soatiga ko'rish — asosiy tezlik ko'rsatkichi */
  viewsPerHour: number;
  subscriberCount: number;
  /** Ko'rish / obunachi. 1 dan katta bo'lsa video kanaldan tashqariga chiqqan */
  reachRatio: number;
  /** 0..100 — qancha yuqori bo'lsa, kirish shunchalik foydali */
  opportunity: number;
  url: string;
}

export interface RadarTopic {
  keyword: string;
  videos: RadarVideo[];
  /** Mavzuning o'rtacha imkoniyat bahosi */
  score: number;
  /** Shu mavzuda topilgan kichik kanallar soni — raqobat ko'rsatkichi */
  smallChannelHits: number;
}

export interface RadarResult {
  seeds: string[];
  checkedVideos: number;
  topics: RadarTopic[];
  /** AI xulosasi: qaysi mavzuga kirish kerak va nega */
  verdict: string | null;
  /** Har mavzu uchun taklif qilingan video g'oyasi */
  ideas: Array<{ keyword: string; title: string; angle: string }>;
}

/** YouTube API javob shakllari */
interface SearchItem {
  id?: { videoId?: string };
  snippet?: { title?: string; channelId?: string; channelTitle?: string; publishedAt?: string };
}
interface VideoItem {
  id: string;
  snippet?: { title?: string; channelId?: string; channelTitle?: string; publishedAt?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
}
interface ChannelItem {
  id: string;
  statistics?: { subscriberCount?: string };
}

type ApiGet = <T>(path: string, params: Record<string, string>, token?: string) => Promise<T>;

export class RadarService {
  constructor(private apiGet: ApiGet) {}

  /**
   * Imkoniyat bahosi.
   *
   * Tezlik qancha yuqori bo'lsa va kanal qancha kichik bo'lsa — shuncha yaxshi.
   * Yangi videolarga ustunlik beriladi, chunki "issig'ida" kirish kerak.
   */
  private scoreVideo(v: Omit<RadarVideo, 'opportunity'>): number {
    if (v.ageHours < 1 || v.viewCount < 500) return 0;

    // Tezlik: 1000 vph dan yuqorisi kuchli signal
    const speed = Math.min(v.viewsPerHour / 1000, 1);

    // Kanal kichikligi: 100k obunachidan past bo'lsa yaxshi, 5k dan past — a'lo
    const smallness =
      v.subscriberCount <= 0 ? 0.5 : Math.max(0, Math.min(1, 1 - Math.log10(Math.max(v.subscriberCount, 100)) / 6));

    // Kanaldan tashqariga chiqish: ko'rish obunachidan ko'p bo'lsa mavzu tortyapti
    const reach = Math.min(v.reachRatio / 10, 1);

    // Yangilik: 72 soatdan yangi bo'lsa to'liq ball
    const freshness = Math.max(0, Math.min(1, 1 - (v.ageHours - 72) / (24 * 14)));

    const raw = speed * 0.35 + smallness * 0.25 + reach * 0.25 + freshness * 0.15;
    return Math.round(raw * 100);
  }

  /** Bitta kalit so'z bo'yicha so'nggi videolarni yig'ish va baholash */
  private async scanKeyword(keyword: string, token?: string, days = 14): Promise<RadarVideo[]> {
    const publishedAfter = new Date(Date.now() - days * 864e5).toISOString();

    const search = await this.apiGet<{ items?: SearchItem[] }>(
      '/search',
      {
        part: 'snippet',
        q: keyword,
        type: 'video',
        order: 'viewCount',
        publishedAfter,
        maxResults: '25',
        relevanceLanguage: 'en',
      },
      token,
    );

    const ids = (search.items ?? []).map((i) => i.id?.videoId).filter((x): x is string => Boolean(x));
    if (ids.length === 0) return [];

    const details = await this.apiGet<{ items?: VideoItem[] }>(
      '/videos',
      { part: 'snippet,statistics', id: ids.join(',') },
      token,
    );

    const channelIds = [...new Set((details.items ?? []).map((v) => v.snippet?.channelId).filter(Boolean))] as string[];
    const subs = new Map<string, number>();

    if (channelIds.length) {
      const chans = await this.apiGet<{ items?: ChannelItem[] }>(
        '/channels',
        { part: 'statistics', id: channelIds.join(',') },
        token,
      );
      for (const c of chans.items ?? []) {
        subs.set(c.id, Number(c.statistics?.subscriberCount ?? 0));
      }
    }

    const now = Date.now();
    const out: RadarVideo[] = [];

    for (const v of details.items ?? []) {
      const publishedAt = v.snippet?.publishedAt ?? '';
      const ageHours = publishedAt ? (now - new Date(publishedAt).getTime()) / 36e5 : 0;
      if (ageHours <= 0) continue;

      const viewCount = Number(v.statistics?.viewCount ?? 0);
      const subscriberCount = subs.get(v.snippet?.channelId ?? '') ?? 0;

      const base = {
        videoId: v.id,
        title: v.snippet?.title ?? '',
        channelId: v.snippet?.channelId ?? '',
        channelTitle: v.snippet?.channelTitle ?? '',
        publishedAt,
        ageHours: Math.round(ageHours),
        viewCount,
        likeCount: Number(v.statistics?.likeCount ?? 0),
        commentCount: Number(v.statistics?.commentCount ?? 0),
        viewsPerHour: Math.round(viewCount / ageHours),
        subscriberCount,
        reachRatio: subscriberCount > 0 ? Number((viewCount / subscriberCount).toFixed(2)) : 0,
        url: `https://youtube.com/watch?v=${v.id}`,
      };

      out.push({ ...base, opportunity: this.scoreVideo(base) });
    }

    return out.sort((a, b) => b.opportunity - a.opportunity);
  }

  /** AI'dan xulosa va video g'oyalari */
  private async advise(topics: RadarTopic[]): Promise<{ verdict: string | null; ideas: RadarResult['ideas'] }> {
    if (topics.length === 0) return { verdict: null, ideas: [] };

    const system = [
      "Sen YouTube strategi. O'zbek tilida javob ber.",
      'Senga qizib turgan mavzular va ularni topgan videolar beriladi.',
      "Har videoda: ko'rish, soatiga ko'rish, kanal obunachilari bor.",
      'Kichik kanalda tez o\'sayotgan video = mavzu qiziq, raqobat kam.',
      '',
      'Faqat JSON: {"verdict": "<2-3 gap: qaysi mavzuga kirish kerak va nega>",',
      '"ideas": [{"keyword": "<mavzu>", "title": "<video sarlavhasi>", "angle": "<qanday yondashuv, 1 gap>"}]}',
      'ideas — har mavzu uchun bittadan, 4 tadan oshmasin.',
    ].join('\n');

    const user = JSON.stringify(
      {
        mavzular: topics.slice(0, 4).map((t) => ({
          mavzu: t.keyword,
          baho: t.score,
          kichik_kanallar: t.smallChannelHits,
          videolar: t.videos.slice(0, 3).map((v) => ({
            sarlavha: v.title,
            korish: v.viewCount,
            soatiga: v.viewsPerHour,
            kanal_obunachi: v.subscriberCount,
            yosh_soat: v.ageHours,
          })),
        })),
      },
      null,
      1,
    );

    try {
      const res = await pollinationsText(system, user, { temperature: 0.7, maxOutputTokens: 1800 });
      const raw = res.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
      const parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as {
        verdict?: unknown;
        ideas?: unknown;
      };

      const ideas = Array.isArray(parsed.ideas)
        ? parsed.ideas
            .filter((i): i is { keyword: string; title: string; angle: string } =>
              Boolean(i && typeof i === 'object' && typeof (i as any).title === 'string'))
            .map((i) => ({
              keyword: String((i as any).keyword ?? ''),
              title: String((i as any).title),
              angle: String((i as any).angle ?? ''),
            }))
            .slice(0, 4)
        : [];

      return {
        verdict: typeof parsed.verdict === 'string' ? parsed.verdict : null,
        ideas,
      };
    } catch (error) {
      logger.warn('Radar AI xulosasi olinmadi', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return { verdict: null, ideas: [] };
    }
  }

  /**
   * Radar: berilgan yo'nalishlar bo'yicha imkoniyatlarni topish.
   *
   * `seeds` — qidiruv kalit so'zlari (mijoz nishasi yoki unga yaqin mavzular).
   */
  async scan(seeds: string[], opts: { token?: string; days?: number; minScore?: number } = {}): Promise<RadarResult> {
    const clean = [...new Set(seeds.map((s) => s.trim()).filter((s) => s.length > 1))].slice(0, 6);
    const minScore = opts.minScore ?? 25;

    if (clean.length === 0) {
      return { seeds: [], checkedVideos: 0, topics: [], verdict: null, ideas: [] };
    }

    const topics: RadarTopic[] = [];
    let checked = 0;

    for (const keyword of clean) {
      try {
        const videos = await this.scanKeyword(keyword, opts.token, opts.days);
        checked += videos.length;

        const good = videos.filter((v) => v.opportunity >= minScore).slice(0, 6);
        if (good.length === 0) continue;

        topics.push({
          keyword,
          videos: good,
          score: Math.round(good.reduce((s, v) => s + v.opportunity, 0) / good.length),
          smallChannelHits: good.filter((v) => v.subscriberCount > 0 && v.subscriberCount < 50_000).length,
        });
      } catch (error) {
        logger.warn('Radar kalit so\'z tekshirilmadi', {
          keyword,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    topics.sort((a, b) => b.score - a.score);

    const { verdict, ideas } = await this.advise(topics);

    logger.info('Radar skani tayyor', {
      kalitlar: clean.length,
      tekshirilgan: checked,
      mavzular: topics.length,
    });

    return { seeds: clean, checkedVideos: checked, topics, verdict, ideas };
  }
}
