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
  niche: string; days: number; duration?: 'any' | 'medium' | 'long'; publishedAfter: string; publishedBefore: string;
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

export type MarketVideoPreview = Pick<NonNullable<ResearchResult['videos']>[number], 'videoId' | 'title' | 'channelId' | 'channelTitle' | 'publishedAt' | 'thumbnail'>;
export type MarketProgress = { completed: number; total: number; channelId: string; videos: MarketVideoPreview[] };

/** The same MCP tool streams real search results while the bounded sample is built. */
export async function streamCompetitorResearch(niche: string, days: number, onProgress: (update: MarketProgress) => void, signal?: AbortSignal, duration: 'any' | 'medium' | 'long' = 'any'): Promise<CompetitorAnalysis> {
  const token = isYouTubeConnected() ? loadToken() : null;
  if (!token) throw new Error('MCP uchun Google ruxsatini ulang.');
  const query = new URLSearchParams({ tool: 'research_competitor_channels', niche, days: String(days), duration, stream: '1' });
  const response = await fetch(`/marketing-mcp?${query}`, { method:'POST', headers:{ Authorization:`Bearer ${token.accessToken}` }, cache:'no-store', signal });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as {error?: string} | null;
    throw new Error(result?.error || 'MCP ulanishi amalga oshmadi.');
  }
  if (!response.body) throw new Error('MCP oqimi mavjud emas.');
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = '', finalResult: CompetitorAnalysis | undefined;
  const parse = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as {type?:string; completed?:number; total?:number; data?:unknown; message?:string};
    if (event.type === 'error') throw new Error(event.message || 'MCP xatosi.');
    if (event.type === 'progress' && typeof event.completed === 'number' && typeof event.total === 'number' && event.data && typeof event.data === 'object' && 'channelId' in event.data && typeof event.data.channelId === 'string' && 'videos' in event.data && Array.isArray(event.data.videos)) {
      const videos = event.data.videos.filter((v): v is MarketVideoPreview => !!v && typeof v === 'object' && typeof v.videoId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v.videoId) && typeof v.title === 'string' && typeof v.channelId === 'string' && typeof v.channelTitle === 'string' && typeof v.publishedAt === 'string' && typeof v.thumbnail === 'string').slice(0,5);
      onProgress({completed:event.completed,total:event.total,channelId:event.data.channelId,videos});
    }
    if (event.type === 'result') {
      const result = event.data;
      if (!result || typeof result !== 'object' || !('channels' in result) || !Array.isArray(result.channels) || !result.channels.length || !('research' in result) || !result.research || typeof result.research !== 'object' || !('topVideos' in result) || !Array.isArray(result.topVideos) || !result.topVideos.length) throw new Error('MCP yetarli ma’lumot qaytarmadi.');
      finalResult = result as CompetitorAnalysis;
    }
  };
  try {
    while (true) {
      const {done,value} = await reader.read();
      buffer += decoder.decode(value, {stream:!done});
      if (buffer.length > 2_000_000) throw new Error('MCP javobi juda katta.');
      const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
      for (const line of lines) parse(line);
      if (done) break;
    }
    parse(buffer);
    if (!finalResult) throw new Error('Qidiruv to‘liq tugamadi.');
    return finalResult;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally { reader.releaseLock(); }
}

export async function validateTopicVideos(query: string, days: number, duration: 'any' | 'medium' | 'long', signal?: AbortSignal): Promise<NonNullable<ResearchResult['videos']>> {
  const token = isYouTubeConnected() ? loadToken() : null;
  if (!token) throw new Error('MCP uchun Google ruxsatini ulang.');
  const params = new URLSearchParams({tool:'validate_topic_videos', query:query.slice(0,120), days:String(days), duration});
  const response = await fetch(`/marketing-mcp?${params}`, {method:'POST', headers:{Authorization:`Bearer ${token.accessToken}`}, cache:'no-store', signal});
  const result = await response.json().catch(()=>null) as {error?:string;data?:{videos?:unknown}} | null;
  if (!response.ok) throw new Error(result?.error || 'Mavzu qidiruvini tekshirib bo‘lmadi.');
  if (!Array.isArray(result?.data?.videos)) throw new Error('YouTube mavzu natijasi to‘liq emas.');
  return result.data.videos as NonNullable<ResearchResult['videos']>;
}
