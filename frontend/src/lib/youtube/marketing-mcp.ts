import { isYouTubeConnected } from '@/lib/api';
import { buildChannelResearch } from '@/lib/youtube/channel-research';
import { loadToken } from '@/lib/youtube/oauth';
import type { YouTubeVideo } from '@/types';

export type MarketingTool = 'get_channel_overview' | 'get_all_videos' | 'get_analytics_over_time' | 'get_top_videos_analytics' | 'get_audience_demographics' | 'get_traffic_sources' | 'analyze_and_suggest_topics';

/** A token is forwarded only to this site's isolated MCP instance for this single request. */
export async function callMarketingMcp(tool: MarketingTool, signal?: AbortSignal): Promise<unknown> {
  const token = isYouTubeConnected() ? loadToken() : null;
  if (!token) throw new Error('MCP uchun brauzer YouTube ruxsati kerak. Quyidagi «MCP uchun Google bilan ulash» tugmasini bosing.');
  const response = await fetch(`/marketing-mcp?tool=${encodeURIComponent(tool)}`, {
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
