import { isYouTubeConnected } from '@/lib/api';
import { buildChannelResearch } from '@/lib/youtube/channel-research';
import { loadToken } from '@/lib/youtube/oauth';
import type { YouTubeVideo, ResearchResult } from '@/types';

export type MarketingTool = 'get_channel_overview' | 'get_all_videos' | 'get_analytics_over_time' | 'get_top_videos_analytics' | 'get_audience_demographics' | 'get_traffic_sources' | 'analyze_and_suggest_topics' | 'search_niche_videos' | 'research_competitor_channels';

/** A token is forwarded only to this site's isolated MCP instance for this single request. */
export async function callMarketingMcp(tool: MarketingTool, signal?: AbortSignal, niche?: string, days?: number): Promise<unknown> {
  const token = isYouTubeConnected() ? loadToken() : null;
  if (!token) throw new Error('MCP uchun brauzer YouTube ruxsati kerak. Quyidagi «MCP uchun Google bilan ulash» tugmasini bosing.');
  const response = await fetch(`/marketing-mcp?tool=${encodeURIComponent(tool)}${niche ? `&niche=${encodeURIComponent(niche)}` : ""}${days !== undefined ? `&days=${encodeURIComponent(String(days))}` : ""}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token.accessToken}` }, cache: 'no-store', signal,
  });
  const result = await response.json().catch(() => null) as { error?: string; data?: unknown } | null;
  if (!response.ok || !result || !('data' in result)) throw new Error(result?.error || 'MCP javobini olib bo‘lmadi.');
  return result.data;
}

export async function getMcpChannelResearch() {
  const [channel, videos] = await Promise.all([callMarketingMcp('get_channel_overview'), callMarketingMcp('get_all_videos')]);
  if (!channel || typeof channel !== 'object' || !('id' in channel) || !('title' in channel) || typeof channel.id !== 'string' || typeof channel.title !== 'string' || !Array.isArray(videos)) {
    throw new Error('MCP kanaldan to‘liq ma’lumot qaytarmadi.');
  }
  const mapped = videos.filter((v): v is Record<string, unknown> => !!v && typeof v === 'object')
    .map((v): YouTubeVideo => ({ id: String(v.id ?? ''), title: String(v.title ?? ''), description: String(v.description ?? ''), thumbnail: String(v.thumbnail ?? ''), publishedAt: String(v.publishedAt ?? ''), viewCount: Number(v.viewCount ?? 0), likeCount: Number(v.likeCount ?? 0), commentCount: Number(v.commentCount ?? 0), duration: String(v.duration ?? '') }));
  return buildChannelResearch({ channelId: channel.id, channelName: channel.title }, mapped);
}

/** Actual public niche search through MCP; no private channel analytics is assumed. */
export async function getMcpNicheResearch(niche: string): Promise<ResearchResult> {
  const result = await callMarketingMcp('search_niche_videos', undefined, niche);
  if (!result || typeof result !== 'object' || !('videos' in result) || !Array.isArray(result.videos) || !result.videos.length || !('niche' in result) || typeof result.niche !== 'string') throw new Error('Bu nisha bo‘yicha video topilmadi yoki ma’lumot to‘liq emas.');
  return result as ResearchResult;
}

export type CompetitorAnalysis = {
  niche: string; days: number; publishedAfter: string; publishedBefore: string;
  averageChannelViews: number;
  channels: Array<{id: string; name: string; videoCount: number; averageViews: number; videos: NonNullable<ResearchResult['videos']>}>;
  topVideos: NonNullable<ResearchResult['videos']>;
  research: ResearchResult;
};
export async function getCompetitorResearch(niche: string, days: number, signal?: AbortSignal): Promise<CompetitorAnalysis> {
  const result = await callMarketingMcp('research_competitor_channels', signal, niche, days);
  if (!result || typeof result !== 'object' || !('channels' in result) || !Array.isArray(result.channels) || !result.channels.length || !('research' in result) || !result.research || typeof result.research !== 'object' || !('topVideos' in result) || !Array.isArray(result.topVideos) || !result.topVideos.length) throw new Error('MCP kanallar bo‘yicha yetarli ma’lumot qaytarmadi.');
  return result as CompetitorAnalysis;
}
