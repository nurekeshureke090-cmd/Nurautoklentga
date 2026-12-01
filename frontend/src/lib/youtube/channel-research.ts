import { isYouTubeConnected, youtubeApi } from '@/lib/api';
import { fetchMyChannel, fetchMyVideos, loadToken } from '@/lib/youtube/oauth';
import type { ResearchResult, YouTubeVideo } from '@/types';

const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'how', 'what', 'why', 'are', 'was', 'the', 'his', 'her', 'all', 'our', 'but', 'not', 'video', 'shorts', 'bir', 'bilan', 'uchun', 'qanday', 'yoki', 'ham', 'dan', 'ning', 'va', 'это', 'как', 'что', 'для', 'los', 'las', 'con', 'una', 'del', 'que']);

/** Channel-only evidence. It is not competitor or market research. */
export function buildChannelResearch(channel: { channelId: string; channelName: string }, videos: YouTubeVideo[]): ResearchResult {
  const useful = videos.filter(v => v.id && v.title.trim()).slice(0, 20);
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
    .map(([keyword, count]) => ({ keyword, count, percentage: Math.round(count * 100 / total) }));
  const avg = (key: 'viewCount' | 'likeCount' | 'commentCount') => Math.round(useful.reduce((sum, v) => sum + (Number.isFinite(v[key]) ? Math.max(0, v[key]) : 0), 0) / useful.length);
  return {
    niche: `Kanalimdagi nisha — ${channel.channelName}`,
    source: 'channel',
    channelName: channel.channelName,
    channelId: channel.channelId,
    language: 'auto',
    videoCount: useful.length,
    averageViews: avg('viewCount'), averageLikes: avg('likeCount'), averageComments: avg('commentCount'),
    keywords, titlePatterns: [], competitors: [],
    videos: useful.map(v => ({ videoId: v.id, title: v.title, description: v.description, publishedAt: v.publishedAt, channelId: channel.channelId, channelTitle: channel.channelName, viewCount: v.viewCount, likeCount: v.likeCount, commentCount: v.commentCount, duration: v.duration, thumbnail: v.thumbnail })),
    generatedAt: new Date().toISOString(),
  };
}

export async function getChannelResearch(): Promise<ResearchResult> {
  if (!isYouTubeConnected()) throw new Error("Avval YouTube bo‘limida kanalingizni ulang.");
  const token = loadToken();
  if (token) {
    const channel = await fetchMyChannel(token.accessToken);
    const videos = await fetchMyVideos(token.accessToken, channel.channelId, 20);
    return buildChannelResearch(channel, videos);
  }
  // Also support accounts connected using server-side OAuth.
  const channel = await youtubeApi.getChannel();
  const videos = await youtubeApi.getVideos(20);
  return buildChannelResearch(channel, videos);
}
