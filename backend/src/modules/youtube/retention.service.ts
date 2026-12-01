/**
 * Retention tahlili — tomoshabinlar videoning qaysi joyida chiqib ketadi va nega.
 *
 * YouTube Analytics `elapsedVideoTimeRatio` o'lchovi videoni 0..1 oralig'ida
 * 101 nuqtaga bo'ladi va har nuqtada qancha auditoriya qolganini beradi.
 * Shu egri chiziqdagi eng katta tushishlar topiladi, har tushish vaqtiga
 * mos transkript bo'lagi olinadi va AI "nega aynan shu yerda ketishyapti"
 * degan savolga javob beradi.
 *
 * Kerak: kanal OAuth bilan ulangan bo'lishi (yt-analytics.readonly ruxsati
 * allaqachon so'raladi) va videoning shu kanalga tegishli bo'lishi.
 */

import { logger } from '../../utils/logger.js';
import { pollinationsText } from '../ai/gemini.client.js';

/** Egri chiziqning bitta nuqtasi */
export interface RetentionPoint {
  /** Videoning qancha qismi o'tgan: 0..1 */
  ratio: number;
  /** Shu nuqtadagi vaqt (sekund) */
  seconds: number;
  /** Qancha auditoriya hali ko'rmoqda: 0..1 */
  watching: number;
}

/** Sezilarli tushish nuqtasi */
export interface RetentionDrop {
  seconds: number;
  timecode: string;
  /** Shu bo'lakda yo'qotilgan auditoriya ulushi (%) */
  lostPercent: number;
  /** Shu paytda hali qolgan auditoriya (%) */
  remainingPercent: number;
  /** Shu paytda aytilayotgan gap (transkript bo'lsa) */
  said: string | null;
}

export interface RetentionAnalysis {
  videoId: string;
  title: string;
  durationSec: number;
  available: boolean;
  /** Ma'lumot yo'q bo'lsa sabab */
  reason?: string;
  /** O'rtacha ko'rilgan ulush (%) */
  averageViewedPercent: number;
  /** Birinchi 30 soniyada qolgan auditoriya (%) — eng muhim ko'rsatkich */
  hookRetentionPercent: number | null;
  curve: RetentionPoint[];
  drops: RetentionDrop[];
  /** AI xulosasi (o'zbekcha) */
  verdict: string | null;
  fixes: string[];
}

function timecode(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export class RetentionService {
  /**
   * Analytics javobini egri chiziqqa aylantirish.
   * Javob `rows: [[ratio, watchRatio, ...], ...]` ko'rinishida keladi.
   */
  private toCurve(
    rows: Array<Array<string | number>>,
    headers: Array<{ name: string }>,
    durationSec: number,
  ): RetentionPoint[] {
    const ratioIdx = headers.findIndex((h) => h.name === 'elapsedVideoTimeRatio');
    const watchIdx = headers.findIndex((h) => h.name === 'audienceWatchRatio');
    if (ratioIdx < 0 || watchIdx < 0) return [];

    return rows
      .map((r) => {
        const ratio = Number(r[ratioIdx]);
        const watching = Number(r[watchIdx]);
        return {
          ratio,
          seconds: Math.round(ratio * durationSec),
          watching,
        };
      })
      .filter((p) => Number.isFinite(p.ratio) && Number.isFinite(p.watching))
      .sort((a, b) => a.ratio - b.ratio);
  }

  /**
   * Chiqib ketish joylarini topish.
   *
   * Alohida nuqtalarni emas, ketma-ket tushayotgan BO'LAKLARni qidiramiz:
   * sponsor o'qishi yoki zerikarli qism bir necha nuqtaga cho'ziladi va
   * ularni alohida ko'rsatish bitta hodisani uch marta takrorlash bo'lardi.
   *
   * Video boshidagi tabiiy tushish ("bu men qidirgan narsa emas") har doim
   * bo'ladi, shuning uchun u hook ko'rsatkichi sifatida alohida beriladi.
   */
  private findDrops(
    curve: RetentionPoint[],
    lines: Array<{ startSec: number; text: string }>,
    limit = 5,
  ): RetentionDrop[] {
    if (curve.length < 3) return [];

    // O'rtacha tushish tezligi — undan sezilarli oshgani "muammoli bo'lak"
    const totalLoss = Math.max(curve[0]!.watching - curve[curve.length - 1]!.watching, 0.001);
    const avgStep = totalLoss / (curve.length - 1);
    const threshold = avgStep * 1.6;

    type Run = { from: number; to: number; lost: number };
    const runs: Run[] = [];
    let current: Run | null = null;

    for (let i = 1; i < curve.length; i++) {
      const prev = curve[i - 1]!;
      const point = curve[i]!;
      // Boshlanishdagi 5% hook hisoblanadi
      if (point.ratio <= 0.05) continue;

      const lost = prev.watching - point.watching;

      if (lost > threshold) {
        if (current) {
          current.to = i;
          current.lost += lost;
        } else {
          current = { from: i - 1, to: i, lost };
        }
      } else if (current) {
        runs.push(current);
        current = null;
      }
    }
    if (current) runs.push(current);

    return runs
      .sort((a, b) => b.lost - a.lost)
      .slice(0, limit)
      .map((run) => {
        const startPoint = curve[run.from]!;
        const endPoint = curve[run.to]!;

        // Bo'lak davomida aytilgan gaplarni yig'amiz
        let said: string | null = null;
        if (lines.length) {
          const within = lines.filter(
            (l) => l.startSec >= startPoint.seconds - 5 && l.startSec <= endPoint.seconds + 5,
          );
          const chosen = within.length
            ? within
            : [...lines].reverse().filter((l) => l.startSec <= startPoint.seconds).slice(0, 1);
          const joined = chosen.map((l) => l.text.trim()).join(' ').trim();
          if (joined) said = joined.slice(0, 400);
        }

        return {
          seconds: startPoint.seconds,
          timecode: timecode(startPoint.seconds),
          lostPercent: Math.round(run.lost * 1000) / 10,
          remainingPercent: Math.round(endPoint.watching * 1000) / 10,
          said,
        };
      })
      .sort((a, b) => a.seconds - b.seconds);
  }

  /** AI'dan "nega ketishyapti" degan savolga javob olish */
  private async explain(
    title: string,
    durationSec: number,
    hook: number | null,
    avg: number,
    drops: RetentionDrop[],
  ): Promise<{ verdict: string | null; fixes: string[] }> {
    if (drops.length === 0) return { verdict: null, fixes: [] };

    const system = [
      "Sen YouTube retention bo'yicha tahlilchisan. O'zbek tilida javob ber.",
      "Senga video sarlavhasi, davomiyligi va tomoshabinlar chiqib ketgan nuqtalar beriladi.",
      "Har nuqtada o'sha paytda aytilgan gap ham bo'lishi mumkin.",
      '',
      'Faqat JSON qaytar: {"verdict": "<2-3 gap: asosiy muammo nimada>",',
      '"fixes": ["<aniq tuzatish>", "..."]}',
      'fixes — 3 tadan 5 tagacha, har biri aniq va bajariladigan bo\'lsin.',
      'Umumiy maslahat berma ("kontentni yaxshilang" kabi) — nuqtalardagi',
      "ma'lumotga tayan.",
    ].join('\n');

    const user = JSON.stringify({
      sarlavha: title,
      davomiylik_sekund: durationSec,
      birinchi_30s_da_qolgan_foiz: hook,
      ortacha_korilgan_foiz: avg,
      chiqib_ketish_nuqtalari: drops.map((d) => ({
        vaqt: d.timecode,
        yoqotilgan_foiz: d.lostPercent,
        qolgan_foiz: d.remainingPercent,
        shu_paytda_aytilgan: d.said,
      })),
    }, null, 1);

    try {
      const res = await pollinationsText(system, user, { temperature: 0.6, maxOutputTokens: 1500 });
      const raw = res.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
      const parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as {
        verdict?: unknown;
        fixes?: unknown;
      };

      return {
        verdict: typeof parsed.verdict === 'string' ? parsed.verdict : null,
        fixes: Array.isArray(parsed.fixes)
          ? parsed.fixes.filter((f): f is string => typeof f === 'string' && f.trim().length > 5).slice(0, 5)
          : [],
      };
    } catch (error) {
      logger.warn('Retention AI xulosasi olinmadi', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return { verdict: null, fixes: [] };
    }
  }

  /**
   * To'liq tahlil.
   *
   * `fetchAnalytics` — analytics so'rovini bajaruvchi funksiya (youtube.service
   * dagi getAnalytics ustiga o'raladi), `fetchTranscript` — transkript olish.
   */
  async analyze(params: {
    videoId: string;
    title: string;
    durationSec: number;
    publishedAt?: string;
    fetchAnalytics: (opts: {
      startDate: string;
      endDate: string;
      metrics: string[];
      dimensions: string[];
      filters: string;
    }) => Promise<{ columnHeaders?: Array<{ name: string }>; rows?: Array<Array<string | number>> }>;
    fetchTranscript: (videoId: string) => Promise<{ lines: Array<{ startSec: number; text: string }> }>;
  }): Promise<RetentionAnalysis> {
    const { videoId, title, durationSec } = params;

    const base: RetentionAnalysis = {
      videoId,
      title,
      durationSec,
      available: false,
      averageViewedPercent: 0,
      hookRetentionPercent: null,
      curve: [],
      drops: [],
      verdict: null,
      fixes: [],
    };

    if (!durationSec || durationSec < 5) {
      return { ...base, reason: 'Video davomiyligi aniqlanmadi' };
    }

    // Video chiqqan kundan bugungacha
    const end = new Date();
    const start = params.publishedAt ? new Date(params.publishedAt) : new Date(end.getTime() - 365 * 864e5);
    const iso = (d: Date) => d.toISOString().slice(0, 10);

    let report: { columnHeaders?: Array<{ name: string }>; rows?: Array<Array<string | number>> };
    try {
      report = await params.fetchAnalytics({
        startDate: iso(start),
        endDate: iso(end),
        metrics: ['audienceWatchRatio', 'relativeRetentionPerformance'],
        dimensions: ['elapsedVideoTimeRatio'],
        filters: `video==${videoId}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      logger.warn('Retention ma\'lumoti olinmadi', { videoId, error: message });
      return {
        ...base,
        reason:
          'Retention ma\'lumoti olinmadi. Video shu ulangan kanalga tegishli bo\'lishi va yetarli ko\'rish to\'plagan bo\'lishi kerak.',
      };
    }

    const curve = this.toCurve(report.rows ?? [], report.columnHeaders ?? [], durationSec);
    if (curve.length < 3) {
      return { ...base, reason: 'Bu video uchun retention ma\'lumoti hali yetarli emas' };
    }

    // Transkript — bo'lmasa ham tahlil ishlaydi
    let lines: Array<{ startSec: number; text: string }> = [];
    try {
      lines = (await params.fetchTranscript(videoId)).lines ?? [];
    } catch {
      // subtitr yo'q — nuqtalar matnsiz beriladi
    }

    const drops = this.findDrops(curve, lines);

    const avg = curve.reduce((s, p) => s + p.watching, 0) / curve.length;
    const hookPoint = curve.find((p) => p.seconds >= 30);
    const hook = hookPoint ? Math.round(hookPoint.watching * 1000) / 10 : null;

    const { verdict, fixes } = await this.explain(
      title,
      durationSec,
      hook,
      Math.round(avg * 1000) / 10,
      drops,
    );

    logger.info('Retention tahlili tayyor', {
      videoId,
      nuqtalar: curve.length,
      tushishlar: drops.length,
      hook,
    });

    return {
      ...base,
      available: true,
      averageViewedPercent: Math.round(avg * 1000) / 10,
      hookRetentionPercent: hook,
      curve,
      drops,
      verdict,
      fixes,
    };
  }
}

export const retentionService = new RetentionService();
