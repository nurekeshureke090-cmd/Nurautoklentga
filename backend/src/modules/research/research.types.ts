import { z } from 'zod';

// Niche configuration
export interface NicheConfig {
  id: string;
  name: string;
  language: string;
  searchKeywords: string[];
  competitorChannels: string[];
  minViews: number;
  maxResults: number;
  /** At least one must appear in title/description, so loose searches stay on-topic. */
  requiredTerms?: string[];
  /** Title words that mark a video as off-niche clickbait. */
  excludedTerms?: string[];
  /** YouTube videoDuration filter; long documentaries use 'long' (over 20 min). */
  videoDuration?: 'any' | 'medium' | 'long';
}

export interface NicheConfigs {
  [key: string]: NicheConfig;
}

// YouTube video data
export interface YouTubeVideo {
  videoId: string;
  title: string;
  description: string;
  publishedAt: string;
  channelId: string;
  channelTitle: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  duration: string;
  thumbnail: string;
}

// Competitor analysis
export interface CompetitorAnalysis {
  channelId: string;
  channelName: string;
  latestVideos: YouTubeVideo[];
  mostViewedVideos: YouTubeVideo[];
  uploadFrequency: string;
  averageViews: number;
  totalVideos: number;
}

// Keyword statistics
export interface KeywordStats {
  keyword: string;
  count: number;
  percentage: number;
}

// Title pattern
export interface TitlePattern {
  pattern: string;
  count: number;
  examples: string[];
}

// Research result
export interface ResearchResult {
  niche: string;
  source?: 'channel';
  channelName?: string;
  channelId?: string;
  language: string;
  videoCount: number;
  averageViews: number;
  averageLikes: number;
  averageComments: number;
  keywords: KeywordStats[];
  titlePatterns: TitlePattern[];
  competitors: CompetitorAnalysis[];
  videos: YouTubeVideo[];
  generatedAt: string;
  vaultDirection?: { thesis: string; sources: string[] };
  sampling?: { days: number; publishedAfter: string; publishedBefore: string; channelCount: number };
}

// Request schemas
export const AnalyzeNicheSchema = z.object({
  niche: z.string().min(1, 'Niche is required'),
});

export type AnalyzeNicheInput = z.infer<typeof AnalyzeNicheSchema>;

// YouTube API response types
export interface YouTubeSearchResponse {
  kind: string;
  etag: string;
  nextPageToken?: string;
  prevPageToken?: string;
  pageInfo: {
    totalResults: number;
    resultsPerPage: number;
  };
  items: Array<{
    kind: string;
    etag: string;
    id: {
      kind: string;
      videoId: string;
    };
    snippet: {
      publishedAt: string;
      channelId: string;
      title: string;
      description: string;
      thumbnails: {
        default: { url: string };
        medium: { url: string };
        high: { url: string };
      };
      channelTitle: string;
      liveBroadcastContent: string;
      publishTime: string;
    };
  }>;
}

export interface YouTubeVideoStatsResponse {
  kind: string;
  etag: string;
  items: Array<{
    kind: string;
    etag: string;
    id: string;
    contentDetails: {
      duration: string;
    };
    statistics: {
      viewCount: string;
      likeCount: string;
      commentCount: string;
    };
  }>;
}

export interface YouTubeChannelVideosResponse {
  kind: string;
  etag: string;
  nextPageToken?: string;
  items: Array<{
    kind: string;
    etag: string;
    id: {
      kind: string;
      videoId: string;
    };
    snippet: {
      publishedAt: string;
      channelId: string;
      title: string;
      description: string;
      thumbnails: {
        default: { url: string };
        medium: { url: string };
        high: { url: string };
      };
      channelTitle: string;
    };
  }>;
}