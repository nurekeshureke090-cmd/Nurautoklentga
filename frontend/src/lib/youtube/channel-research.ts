import { isYouTubeConnected, youtubeApi } from '@/lib/api';
import { fetchMyChannel, fetchMyVideos, fetchRelatedVideos, loadToken } from '@/lib/youtube/oauth';
import type { ResearchResult, YouTubeVideo } from '@/types';
import { fetchTranscript } from '@/lib/youtube/client';

type RelatedYouTubeVideo = YouTubeVideo & { channelId: string; channelTitle: string };

const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'how', 'what', 'why', 'are', 'was', 'the', 'his', 'her', 'all', 'our', 'but', 'not', 'video', 'shorts', 'bir', 'bilan', 'uchun', 'qanday', 'yoki', 'ham', 'dan', 'ning', 'va', 'это', 'как', 'что', 'для', 'los', 'las', 'con', 'una', 'del', 'que']);

/** Channel-only evidence. It is not competitor or market research. */
export function buildChannelResearch(channel: { channelId: string; channelName: string }, videos: YouTubeVideo[], related: RelatedYouTubeVideo[] = [], transcripts: Array<{ videoId: string; title: string; language: string | null; text: string }> = []): ResearchResult {
  const useful = videos.filter(v => v.id && v.title.trim()).slice(0, 50);
  const marketVideos = related.filter(v => v.id && v.title.trim()).slice(0, 150);
  if (!useful.length) throw new Error("Kanalingizda tahlil uchun ochiq videolar topilmadi. Avval kamida bitta ochiq video joylang.");

  const counts = new Map<string, number>();
  let total = 0;
  for (const video of useful) {
    const words = video.title.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    for (const word of words) {
      if (word.length < 3 || STOP_WORDS.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
      total++;
    }
  }
  const keywords = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 20)
    .map(([keyword, count]) => ({ keyword, count, percentage: total > 0 ? Math.round(count * 100 / total) : 0 }));
  const avg = (key: 'viewCount' | 'likeCount' | 'commentCount') => Math.round(useful.reduce((sum, v) => sum + (Number.isFinite(v[key]) ? Math.max(0, v[key]) : 0), 0) / useful.length);
  return {
    niche: `Kanalimdagi nisha — ${channel.channelName}`,
    source: 'channel',
    channelName: channel.channelName,
    channelId: channel.channelId,
    language: 'auto',
    videoCount: useful.length + marketVideos.length,
    averageViews: marketVideos.length ? Math.round(marketVideos.reduce((s, v) => s + v.viewCount, 0) / marketVideos.length) : avg('viewCount'),
    averageLikes: marketVideos.length ? Math.round(marketVideos.reduce((s, v) => s + v.likeCount, 0) / marketVideos.length) : avg('likeCount'),
    averageComments: marketVideos.length ? Math.round(marketVideos.reduce((s, v) => s + v.commentCount, 0) / marketVideos.length) : avg('commentCount'),
    keywords, titlePatterns: [],
    competitors: [...new Set(marketVideos.map(v => v.channelId).filter(Boolean))].map(id => {
      const sample = marketVideos.filter(v => v.channelId === id);
      return { channelId: id, channelName: sample[0]?.channelTitle ?? id, averageViews: Math.round(sample.reduce((s, v) => s + v.viewCount, 0) / sample.length), totalVideos: sample.length, uploadFrequency: 'Qidiruv namunasi' };
    }).sort((a, b) => b.averageViews - a.averageViews).slice(0, 10),
    videoTranscripts: transcripts.filter(t => t.text).slice(0, 8),
    channelVideos: useful.map(v => ({ videoId: v.id, title: v.title, description: v.description, publishedAt: v.publishedAt, channelId: channel.channelId, channelTitle: channel.channelName, viewCount: v.viewCount, likeCount: v.likeCount, commentCount: v.commentCount, duration: v.duration, thumbnail: v.thumbnail })),
    videos: marketVideos.map(v => ({ videoId: v.id, title: v.title, description: v.description, publishedAt: v.publishedAt, channelId: v.channelId, channelTitle: v.channelTitle, viewCount: v.viewCount, likeCount: v.likeCount, commentCount: v.commentCount, duration: v.duration, thumbnail: v.thumbnail })),
    generatedAt: new Date().toISOString(),
  };
}

export async function getChannelResearch(): Promise<ResearchResult> {
  if (!isYouTubeConnected()) throw new Error("Avval YouTube bo‘limida kanalingizni ulang.");
  const token = loadToken();
  if (token) {
    const channel = await fetchMyChannel(token.accessToken);
    const videos = await fetchMyVideos(token.accessToken, channel.channelId, 50);
    const words = videos.flatMap(v => v.title.toLocaleLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])
      .filter(w => !STOP_WORDS.has(w));
    const counts = new Map<string, number>();
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    const seeds = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([word]) => word);
    const queries = seeds.length >= 3 ? [seeds.slice(0, 3).join(' '), seeds.slice(3, 6).join(' ') || seeds.slice(0, 3).join(' '), seeds.slice(6, 9).join(' ') || seeds.slice(0, 3).join(' ')] : [channel.channelName];
    let related: RelatedYouTubeVideo[] = [];
    try { related = await fetchRelatedVideos(token.accessToken, channel.channelId, queries); } catch { /* Keep own-channel analysis available if public search quota is unavailable. */ }
    const transcriptTargets = [...videos.slice(0, 3), ...related.slice(0, 5)];
    const transcripts = await Promise.all(transcriptTargets.map(async (video) => {
      try {
        const result = await fetchTranscript(video.id);
        return result.available ? { videoId: video.id, title: video.title, language: result.language, text: result.text.slice(0, 2500) } : null;
      } catch { return null; }
    }));
    return buildChannelResearch(channel, videos, related, transcripts.filter((v): v is NonNullable<typeof v> => Boolean(v)));
  }
  // Also support accounts connected using server-side OAuth.
  const channel = await youtubeApi.getChannel();
  const videos = await youtubeApi.getVideos(50);
  return buildChannelResearch(channel, videos);
}
