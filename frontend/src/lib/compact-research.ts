import type { ResearchResult } from '@/types';

/** Keep only the fields the analysis API accepts, and drop long descriptions. */
export function compactResearch(research: ResearchResult): ResearchResult {
  const videos = (research.videos ?? []).slice(0, 40).map((video) => ({
    videoId: String(video.videoId ?? '').slice(0, 64),
    title: String(video.title ?? '').slice(0, 180),
    description: '',
    publishedAt: String(video.publishedAt ?? ''),
    channelId: String(video.channelId ?? ''),
    channelTitle: String(video.channelTitle ?? '').slice(0, 120),
    viewCount: Number(video.viewCount) || 0,
    likeCount: Number(video.likeCount) || 0,
    commentCount: Number(video.commentCount) || 0,
    duration: String(video.duration ?? ''),
    thumbnail: '',
  }));
  const sampling = research.sampling
    && research.sampling.days >= 1 && research.sampling.days <= 365
    && research.sampling.channelCount >= 1 && research.sampling.channelCount <= 35
    ? research.sampling
    : undefined;
  const manual = videos.length === 0;
  return {
    niche: String(research.niche ?? '').slice(0, 200) || 'history',
    source: research.source,
    language: String(research.language ?? 'en').slice(0, 40),
    videoCount: manual ? 0 : (Number(research.videoCount) || videos.length),
    averageViews: Number(research.averageViews) || 0,
    averageLikes: Number(research.averageLikes) || 0,
    averageComments: Number(research.averageComments) || 0,
    keywords: (research.keywords ?? []).slice(0, 30).map((item) => ({
      keyword: String(item.keyword ?? '').slice(0, 80),
      count: Number(item.count) || 0,
      percentage: Number(item.percentage) || 0,
    })),
    titlePatterns: (research.titlePatterns ?? []).slice(0, 12).map((item) => ({
      pattern: String(item.pattern ?? '').slice(0, 120),
      count: Number(item.count) || 0,
      examples: (item.examples ?? []).slice(0, 4).map((example) => String(example).slice(0, 160)),
    })),
    competitors: (research.competitors ?? []).slice(0, 20).map((item) => ({
      channelId: String((item as { channelId?: string }).channelId ?? 'channel').slice(0, 80),
      channelName: String(item.channelName ?? '').slice(0, 160),
      latestVideos: [],
      mostViewedVideos: [],
      averageViews: Number(item.averageViews) || 0,
      totalVideos: Number(item.totalVideos) || 0,
      uploadFrequency: String(item.uploadFrequency ?? 'unknown').slice(0, 80),
    })),
    videos,
    generatedAt: research.generatedAt || new Date().toISOString(),
    ...(manual ? { manualTopic: true as const } : {}),
    ...(research.wikipedia ? { wikipedia: research.wikipedia } : {}),
    ...(research.wikinews ? { wikinews: research.wikinews } : {}),
    ...(research.vaultDirection ? { vaultDirection: research.vaultDirection } : {}),
    ...(sampling ? { sampling } : {}),
  } as ResearchResult;
}
