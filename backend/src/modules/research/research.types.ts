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
  /** Match requiredTerms against the title only (not the description). */
  requiredInTitle?: boolean;
  /** YouTube videoDuration filter; long documentaries use 'long' (over 20 min). */
  videoDuration?: 'any' | 'medium' | 'long';
  /** Not offered in niche pickers; still accepted for old saved projects. */
  hidden?: boolean;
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
  /** User-entered topic; no YouTube market sample was collected. */
  manualTopic?: true;
  source?: 'channel';
  channelName?: string;
  channelId?: string;
  channelVideos?: YouTubeVideo[];
  videoTranscripts?: Array<{ videoId: string; title?: string; language: string | null; text: string }>;
  /** Public thumbnail stills supplied to Gemini's multimodal analysis, never full-motion frames. */
  visualSamples?: Array<{ videoId: string; title: string; channelTitle: string; thumbnail: string }>;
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
  vaultDirection?: { thesis: string; sources: string[]; evidence?: string };
  wikipedia?: { query: string; fetchedAt: string; articles: Array<{ pageId: number; title: string; url: string; extract: string }> };
  wikinews?: { query: string; fetchedAt: string; ideaTitle?: string; article: { pageId: number; title: string; url: string; extract: string } };
  sampling?: { mode?: 'date-window' | 'reference-channels-latest'; days: number; publishedAfter: string; publishedBefore: string; channelCount: number };
  /** Free vidIQ-style metrics computed from public YouTube data. */
  insights?: NicheInsights;
}

export interface OutlierVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  viewCount: number;
  /** Views divided by the channel's lifetime average views per video. */
  outlierScore: number;
  /** Average views per hour since upload. */
  viewsPerHour: number;
  /** (likes + comments) / views, 0..1. */
  engagementRate: number;
  publishedAt: string;
  thumbnail: string;
}

export interface KeywordIdea {
  keyword: string;
  /** Rank in YouTube search autocomplete (1 = most searched suggestion). */
  rank: number;
  /** How many sampled top videos already target it in the title (competition proxy). */
  competingVideos: number;
  /** 0..100: higher means searched and less covered. */
  opportunity: number;
}

export interface NicheInsights {
  outliers: OutlierVideo[];
  keywordIdeas: KeywordIdea[];
  medianViewsPerHour: number;
  medianEngagementRate: number;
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