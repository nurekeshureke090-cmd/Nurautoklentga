import { type KeywordIdea, type NicheInsights, type OutlierVideo, type YouTubeVideo } from "./research.types.js";

/**
 * Free vidIQ-style metrics from public YouTube data only:
 * - outlier score: video views / channel's lifetime average views per video
 * - views per hour since upload
 * - engagement: (likes + comments) / views
 * - keyword ideas: YouTube search autocomplete ranked against how many sampled titles already use them
 */

export type ChannelAverage = Map<string, number>;

const median = (values: number[]): number => {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return 0;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
};

export function hoursSince(publishedAt: string, now: number): number {
  const t = Date.parse(publishedAt);
  return Number.isFinite(t) ? Math.max(1, (now - t) / 3_600_000) : NaN;
}

export function buildOutliers(videos: YouTubeVideo[], channelAverage: ChannelAverage, now = Date.now()): OutlierVideo[] {
  return videos
    .flatMap((v) => {
      const avg = channelAverage.get(v.channelId);
      const hours = hoursSince(v.publishedAt, now);
      if (!avg || avg <= 0 || !Number.isFinite(hours) || v.viewCount <= 0) return [];
      return [{
        videoId: v.videoId,
        title: v.title,
        channelTitle: v.channelTitle,
        viewCount: v.viewCount,
        outlierScore: Math.round((v.viewCount / avg) * 10) / 10,
        viewsPerHour: Math.round(v.viewCount / hours),
        engagementRate: Math.round(((v.likeCount + v.commentCount) / v.viewCount) * 10_000) / 10_000,
        publishedAt: v.publishedAt,
        thumbnail: v.thumbnail,
      }];
    })
    .sort((a, b) => b.outlierScore - a.outlierScore)
    .slice(0, 10);
}

export function buildKeywordIdeas(suggestions: string[], videos: Pick<YouTubeVideo, "title">[]): KeywordIdea[] {
  const titles = videos.map((v) => v.title.toLocaleLowerCase());
  const seen = new Set<string>();
  const ideas: KeywordIdea[] = [];
  suggestions.forEach((raw, index) => {
    const keyword = raw.trim().toLocaleLowerCase();
    if (!keyword || seen.has(keyword)) return;
    seen.add(keyword);
    const words = keyword.split(/\s+/).filter((w) => w.length > 2);
    const competingVideos = titles.filter((t) => words.length > 0 && words.every((w) => t.includes(w))).length;
    const demand = Math.max(0, 100 - index * 5); // earlier autocomplete = more searched
    const coverage = titles.length ? competingVideos / titles.length : 0;
    ideas.push({ keyword, rank: index + 1, competingVideos, opportunity: Math.round(demand * (1 - coverage)) });
  });
  return ideas.sort((a, b) => b.opportunity - a.opportunity).slice(0, 15);
}

export function buildInsights(videos: YouTubeVideo[], channelAverage: ChannelAverage, suggestions: string[], now = Date.now()): NicheInsights {
  const vph = videos.map((v) => v.viewCount / hoursSince(v.publishedAt, now));
  const engagement = videos.filter((v) => v.viewCount > 0).map((v) => (v.likeCount + v.commentCount) / v.viewCount);
  return {
    outliers: buildOutliers(videos, channelAverage, now),
    keywordIdeas: buildKeywordIdeas(suggestions, videos),
    medianViewsPerHour: Math.round(median(vph)),
    medianEngagementRate: Math.round(median(engagement) * 10_000) / 10_000,
  };
}

/** YouTube search autocomplete (no key, no quota). Returns [] on any failure. */
export async function fetchYouTubeSuggestions(query: string, language: string, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  try {
    const params = new URLSearchParams({ client: "firefox", ds: "yt", hl: language, q: query });
    const res = await fetchImpl(`https://suggestqueries.google.com/complete/search?${params}`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const body = JSON.parse(await res.text()) as unknown;
    const list = Array.isArray(body) && Array.isArray(body[1]) ? body[1] : [];
    return list.filter((s): s is string => typeof s === "string" && s.length <= 150).slice(0, 10);
  } catch {
    return [];
  }
}
