import {
  type NicheConfig,
  type YouTubeVideo,
  type YouTubeSearchResponse,
  type YouTubeVideoStatsResponse,
  type YouTubeChannelVideosResponse,
  type CompetitorAnalysis,
  type KeywordStats,
  type TitlePattern,
  type ResearchResult,
} from "./research.types.js";
import { NICHE_CONFIGS } from "./niches.config.js";
import { logger } from "../../utils/logger.js";
import { type YouTubeAccount } from "../youtube/youtube.types.js";
import { youtubeQueries } from "../../database/queries.js";
import { AppError } from "../../middlewares/errorHandler.js";

type ResearchAccount = Pick<YouTubeAccount, "access_token">;

export class ResearchService {
  private readonly MAX_VIDEOS = 50;
  // private readonly MIN_VIEWS = 1000; // 🔥 100,000 dan 1000 ga tushirildi
  private readonly STOP_WORDS = new Set([
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "by",
    "for",
    "from",
    "has",
    "he",
    "in",
    "is",
    "it",
    "its",
    "of",
    "on",
    "that",
    "the",
    "to",
    "was",
    "were",
    "will",
    "with",
    "i",
    "you",
    "we",
    "they",
    "my",
    "your",
    "our",
    "their",
    "me",
    "him",
    "her",
    "us",
    "them",
    "this",
    "that",
    "these",
    "those",
    "then",
    "than",
    "so",
    "too",
    "also",
    "very",
    "just",
    "but",
    "not",
    "now",
    "then",
    "there",
    "when",
    "where",
    "which",
    "who",
    "whom",
    "whose",
    "why",
    "how",
  ]);

  getNiches(): Array<{ id: string; name: string; language: string }> {
    return Object.values(NICHE_CONFIGS).map((config) => ({
      id: config.id,
      name: config.name,
      language: config.language,
    }));
  }

  getNicheConfig(nicheId: string): NicheConfig | null {
    return NICHE_CONFIGS[nicheId] || null;
  }

  async analyzeNiche(nicheId: string, userId: number, browserToken?: string): Promise<ResearchResult> {
    logger.info(`Starting research for niche: ${nicheId}`);

    const config = this.getNicheConfig(nicheId);
    if (!config) {
      throw new Error(`Niche "${nicheId}" not found`);
    }

    const account = browserToken ? { access_token: browserToken } : await this.getYouTubeAccount(userId);
    if (!account) {
      throw new Error(
        "No YouTube account connected. Please connect a YouTube account first.",
      );
    }

    const videos = await this.searchVideos(config, account);
    logger.info(`Collected ${videos.length} videos for niche: ${nicheId}`);

    const enrichedVideos = await this.enrichVideoStats(videos, account);
    logger.info(`Enriched ${enrichedVideos.length} videos with statistics`);

    const competitors = await this.analyzeCompetitors(config, account);
    logger.info(`Analyzed ${competitors.length} competitor channels`);

    const keywords = this.extractKeywords(enrichedVideos);
    const titlePatterns = this.extractTitlePatterns(enrichedVideos);

    const avgViews = this.calculateAverageViews(enrichedVideos);
    const avgLikes = this.calculateAverageLikes(enrichedVideos);
    const avgComments = this.calculateAverageComments(enrichedVideos);

    const result: ResearchResult = {
      niche: config.name,
      language: config.language,
      videoCount: enrichedVideos.length,
      averageViews: avgViews,
      averageLikes: avgLikes,
      averageComments: avgComments,
      keywords,
      titlePatterns,
      competitors,
      videos: enrichedVideos,
      generatedAt: new Date().toISOString(),
    };

    logger.info(`Research completed for niche: ${nicheId}`);
    return result;
  }

  private async searchVideos(
    config: NicheConfig,
    account: ResearchAccount,
  ): Promise<YouTubeVideo[]> {
    const allVideos: YouTubeVideo[] = [];
    let nextPageToken: string | undefined;

    for (const keyword of config.searchKeywords) {
      let pageToken = nextPageToken;
      let attempts = 0;

      while (attempts < 3 && allVideos.length < this.MAX_VIDEOS) {
        const response = await this.searchYouTube(
          keyword,
          config.language,
          pageToken,
          account.access_token,
        );

        if (!response || !response.items) {
          break;
        }

        const videos = response.items
          .map((item) => this.mapSearchItemToVideo(item))
          .filter((video): video is YouTubeVideo => video !== null);

        allVideos.push(...videos);

        pageToken = response.nextPageToken;
        attempts++;

        if (!pageToken || allVideos.length >= this.MAX_VIDEOS) {
          break;
        }

        await this.sleep(100);
      }

      if (allVideos.length >= this.MAX_VIDEOS) {
        break;
      }
    }

    const uniqueVideos = this.removeDuplicates(allVideos);

    return uniqueVideos
      .sort(
        (a, b) =>
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
      )
      .slice(0, this.MAX_VIDEOS);
  }

  private async searchYouTube(
    query: string,
    language: string,
    pageToken: string | undefined,
    accessToken: string,
  ): Promise<YouTubeSearchResponse | null> {
    try {
      const params = new URLSearchParams({
        part: "snippet",
        q: query,
        type: "video",
        maxResults: "25",
        order: "date",
        relevanceLanguage: language,
      });

      if (pageToken) {
        params.append("pageToken", pageToken);
      }

      const response = await fetch(
        `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      if (!response.ok) {
        if (response.status === 401) {
          throw new AppError("YouTube ruxsati muddati tugagan. Kanalni qayta ulang.", 400);
        }
        if (response.status === 403) {
          throw new AppError("YouTube tadqiqotga ruxsat bermadi. API yoqilganini va kvotani tekshiring.", 403);
        }
        throw new AppError("YouTube qidiruvi ishlamadi. Keyinroq qayta urinib ko‘ring.", 502);
      }

      const data = (await response.json()) as YouTubeSearchResponse;
      return data;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("YouTube serveriga ulanib bo‘lmadi. Keyinroq qayta urinib ko‘ring.", 502);
    }
  }

  private mapSearchItemToVideo(item: any): YouTubeVideo | null {
    if (!item.id || !item.id.videoId) {
      return null;
    }

    return {
      videoId: item.id.videoId,
      title: item.snippet.title || "",
      description: item.snippet.description || "",
      publishedAt: item.snippet.publishedAt,
      channelId: item.snippet.channelId,
      channelTitle: item.snippet.channelTitle || "",
      viewCount: 0,
      likeCount: 0,
      commentCount: 0,
      duration: "",
      thumbnail: item.snippet.thumbnails?.medium?.url || "",
    };
  }

  // 🔥 FIX: MIN_VIEWS filterini o'chiramiz (yoki kamaytiramiz)
  private async enrichVideoStats(
    videos: YouTubeVideo[],
    account: ResearchAccount,
  ): Promise<YouTubeVideo[]> {
    const enriched: YouTubeVideo[] = [];

    for (let i = 0; i < videos.length; i += 10) {
      const batch = videos.slice(i, i + 10);
      const videoIds = batch.map((v) => v.videoId).join(",");

      try {
        const stats = await this.getVideoStats(videoIds, account.access_token);

        if (stats && stats.items) {
          const statsMap = new Map(
            stats.items.map((item) => [
              item.id,
              {
                viewCount: parseInt(item.statistics?.viewCount || "0", 10),
                likeCount: parseInt(item.statistics?.likeCount || "0", 10),
                commentCount: parseInt(
                  item.statistics?.commentCount || "0",
                  10,
                ),
                duration: item.contentDetails?.duration || "",
              },
            ]),
          );

          for (const video of batch) {
            const stat = statsMap.get(video.videoId);
            if (stat) {
              enriched.push({
                ...video,
                viewCount: stat.viewCount,
                likeCount: stat.likeCount,
                commentCount: stat.commentCount,
                duration: stat.duration,
              });
            }
          }
        }

        await this.sleep(100);
      } catch (error) {
        logger.error(`Error fetching stats for batch ${i}:`, error);
      }
    }

    // 🔥 FIX: MIN_VIEWS filterini o'chiramiz (hozircha barcha videolarni qaytaramiz)
    // return enriched.filter((v) => v.viewCount >= this.MIN_VIEWS);
    
    // Hozircha barcha videolarni qaytaramiz
    return enriched;
  }

  private async getVideoStats(
    videoIds: string,
    accessToken: string,
  ): Promise<YouTubeVideoStatsResponse | null> {
    try {
      const params = new URLSearchParams({
        part: "statistics,contentDetails",
        id: videoIds,
      });

      const response = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      if (!response.ok) {
        const error = await response.json();
        logger.error("YouTube stats error:", error);
        return null;
      }

      const data = (await response.json()) as YouTubeVideoStatsResponse;
      return data;
    } catch (error) {
      logger.error("Error fetching video stats:", error);
      return null;
    }
  }

  private async analyzeCompetitors(
    config: NicheConfig,
    account: ResearchAccount,
  ): Promise<CompetitorAnalysis[]> {
    const results: CompetitorAnalysis[] = [];

    for (const channelId of config.competitorChannels) {
      try {
        logger.info(`Analyzing competitor channel: ${channelId}`);
        const analysis = await this.analyzeSingleCompetitor(channelId, account);
        if (analysis) {
          results.push(analysis);
          logger.info(`Competitor analysis complete: ${analysis.channelName}`);
        }
        await this.sleep(500);
      } catch (error) {
        logger.error(`Error analyzing competitor ${channelId}:`, error);
      }
    }

    return results;
  }

  private async analyzeSingleCompetitor(
    channelId: string,
    account: ResearchAccount,
  ): Promise<CompetitorAnalysis | null> {
    try {
      const channelInfo = await this.getChannelInfo(
        channelId,
        account.access_token,
      );
      if (!channelInfo) {
        logger.warn(`Channel ${channelId} not found`);
        return null;
      }

      const videos = await this.getChannelVideos(
        channelId,
        account.access_token,
        20,
      );

      if (!videos || videos.length === 0) {
        logger.warn(`No videos found for channel ${channelId}`);
        return null;
      }

      const videoIds = videos.map((v) => v.videoId).join(",");
      const stats = await this.getVideoStats(videoIds, account.access_token);

      if (!stats || !stats.items) {
        logger.warn(`No stats found for videos of channel ${channelId}`);
        return null;
      }

      const enrichedVideos: YouTubeVideo[] = [];
      const statsMap = new Map(
        stats.items.map((item) => [
          item.id,
          {
            viewCount: parseInt(item.statistics?.viewCount || "0", 10),
            likeCount: parseInt(item.statistics?.likeCount || "0", 10),
            commentCount: parseInt(item.statistics?.commentCount || "0", 10),
            duration: item.contentDetails?.duration || "",
          },
        ]),
      );

      for (const video of videos) {
        const stat = statsMap.get(video.videoId);
        if (stat) {
          enrichedVideos.push({
            ...video,
            viewCount: stat.viewCount,
            likeCount: stat.likeCount,
            commentCount: stat.commentCount,
            duration: stat.duration,
          });
        }
      }

      if (enrichedVideos.length === 0) {
        logger.warn(`No enriched videos for channel ${channelId}`);
        return null;
      }

      const avgViews =
        enrichedVideos.reduce((sum, v) => sum + v.viewCount, 0) /
        enrichedVideos.length;
      const uploadFrequency = this.calculateUploadFrequency(enrichedVideos);
      const mostViewed = [...enrichedVideos]
        .sort((a, b) => b.viewCount - a.viewCount)
        .slice(0, 5);

      return {
        channelId,
        channelName:
          enrichedVideos[0]?.channelTitle || channelInfo.name || "Unknown",
        latestVideos: enrichedVideos.slice(0, 10),
        mostViewedVideos: mostViewed,
        uploadFrequency,
        averageViews: Math.round(avgViews),
        totalVideos: enrichedVideos.length,
      };
    } catch (error) {
      logger.error(`Error analyzing competitor ${channelId}:`, error);
      return null;
    }
  }

  private async getChannelInfo(
    channelId: string,
    accessToken: string,
  ): Promise<{ id: string; name: string; thumbnail: string } | null> {
    try {
      const response = await fetch(
        `https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${channelId}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as any;
      if (!data.items || data.items.length === 0) {
        return null;
      }

      const channel = data.items[0];
      return {
        id: channel.id,
        name: channel.snippet.title,
        thumbnail: channel.snippet.thumbnails?.default?.url || "",
      };
    } catch (error) {
      logger.error(`Error getting channel info for ${channelId}:`, error);
      return null;
    }
  }

  private async getChannelVideos(
    channelId: string,
    accessToken: string,
    maxResults: number = 50,
  ): Promise<YouTubeVideo[]> {
    try {
      const params = new URLSearchParams({
        part: "snippet",
        channelId: channelId,
        maxResults: Math.min(maxResults, 50).toString(),
        order: "date",
        type: "video",
      });

      const response = await fetch(
        `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      if (!response.ok) {
        return [];
      }

      const data = (await response.json()) as YouTubeChannelVideosResponse;

      return data.items
        .map((item) => this.mapSearchItemToVideo(item))
        .filter((video): video is YouTubeVideo => video !== null);
    } catch (error) {
      logger.error(`Error getting channel videos for ${channelId}:`, error);
      return [];
    }
  }

  private calculateUploadFrequency(videos: YouTubeVideo[]): string {
    if (videos.length < 2) {
      return "less than 1/week";
    }

    const sorted = [...videos].sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    );

    const first = new Date(sorted[0].publishedAt);
    const last = new Date(sorted[sorted.length - 1].publishedAt);
    const daysDiff = (first.getTime() - last.getTime()) / (1000 * 60 * 60 * 24);

    if (daysDiff < 1) {
      return `${sorted.length} per day`;
    }

    const videosPerWeek = (sorted.length / daysDiff) * 7;
    if (videosPerWeek >= 7) {
      return `${Math.round(videosPerWeek)} per week`;
    } else if (videosPerWeek >= 1) {
      return `${Math.round(videosPerWeek)} per week`;
    } else if (videosPerWeek * 30 >= 1) {
      return `${Math.round(videosPerWeek * 30)} per month`;
    } else {
      return "less than 1/month";
    }
  }

  private extractKeywords(videos: YouTubeVideo[]): KeywordStats[] {
    const wordCount = new Map<string, number>();
    let totalWords = 0;

    for (const video of videos) {
      const words = video.title
        .toLowerCase()
        .replace(/[^a-zA-Z\s]/g, "")
        .split(/\s+/)
        .filter((word) => word.length > 2 && !this.STOP_WORDS.has(word));

      for (const word of words) {
        wordCount.set(word, (wordCount.get(word) || 0) + 1);
        totalWords++;
      }
    }

    const sorted = Array.from(wordCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20);

    return sorted.map(([keyword, count]) => ({
      keyword,
      count,
      percentage: Math.round((count / totalWords) * 100),
    }));
  }

  private extractTitlePatterns(videos: YouTubeVideo[]): TitlePattern[] {
    const patterns = new Map<string, { count: number; examples: string[] }>();

    const patternRegexes = [
      { pattern: "The Last", regex: /\bthe last\b/i },
      { pattern: "I Found", regex: /\bi found\b/i },
      { pattern: "Never", regex: /\bnever\b/i },
      { pattern: "True Story", regex: /\btrue story\b/i },
      { pattern: "This Is", regex: /\bthis is\b/i },
      { pattern: "They", regex: /\bthey\b/i },
      { pattern: "What If", regex: /\bwhat if\b/i },
      { pattern: "How To", regex: /\bhow to\b/i },
      { pattern: "My", regex: /\bmy\b/i },
      { pattern: "The Truth", regex: /\bthe truth\b/i },
      { pattern: "Real", regex: /\breal\b/i },
      { pattern: "Found", regex: /\bfound\b/i },
    ];

    for (const video of videos) {
      for (const { pattern, regex } of patternRegexes) {
        if (regex.test(video.title)) {
          const existing = patterns.get(pattern);
          if (existing) {
            existing.count++;
            if (existing.examples.length < 3) {
              existing.examples.push(video.title);
            }
          } else {
            patterns.set(pattern, { count: 1, examples: [video.title] });
          }
        }
      }
    }

    return Array.from(patterns.entries())
      .map(([pattern, data]) => ({
        pattern,
        count: data.count,
        examples: data.examples,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }

  private calculateAverageViews(videos: YouTubeVideo[]): number {
    if (videos.length === 0) return 0;
    const sum = videos.reduce((acc, v) => acc + v.viewCount, 0);
    return Math.round(sum / videos.length);
  }

  private calculateAverageLikes(videos: YouTubeVideo[]): number {
    if (videos.length === 0) return 0;
    const sum = videos.reduce((acc, v) => acc + v.likeCount, 0);
    return Math.round(sum / videos.length);
  }

  private calculateAverageComments(videos: YouTubeVideo[]): number {
    if (videos.length === 0) return 0;
    const sum = videos.reduce((acc, v) => acc + v.commentCount, 0);
    return Math.round(sum / videos.length);
  }

  private removeDuplicates(videos: YouTubeVideo[]): YouTubeVideo[] {
    const seen = new Set<string>();
    return videos.filter((video) => {
      if (seen.has(video.videoId)) {
        return false;
      }
      seen.add(video.videoId);
      return true;
    });
  }

  private async getYouTubeAccount(userId: number): Promise<YouTubeAccount | null> {
    try {
      const account = youtubeQueries.findByUserId.get(userId) as
        | YouTubeAccount
        | undefined;

      if (!account) {
        logger.warn("No YouTube account found for user", { userId });
        return null;
      }

      const expiryDate = account.token_expiry
        ? new Date(account.token_expiry)
        : null;
      const now = new Date();
      const fiveMinutesFromNow = new Date(now.getTime() + 5 * 60 * 1000);

      if (expiryDate && expiryDate < fiveMinutesFromNow) {
        logger.info(
          "YouTube token is expired or about to expire, refreshing...",
        );

        const { YouTubeOAuth } = await import("../youtube/youtube.oauth.js");
        const youtubeOAuth = new YouTubeOAuth();

        try {
          const newTokens = await youtubeOAuth.refreshAccessToken(
            account.refresh_token,
          );

          const tokenExpiry = newTokens.expires_in
            ? new Date(Date.now() + newTokens.expires_in * 1000).toISOString()
            : null;

          youtubeQueries.updateTokens.run(
            newTokens.access_token,
            account.refresh_token,
            tokenExpiry,
            userId,
          );

          const updatedAccount = youtubeQueries.findByUserId.get(userId) as
            | YouTubeAccount
            | undefined;

          if (updatedAccount) {
            logger.info("YouTube token refreshed successfully");
            return updatedAccount;
          }
        } catch (refreshError) {
          logger.error("Failed to refresh YouTube token:", refreshError);
          return null;
        }
      }

      return account;
    } catch (error) {
      logger.error("Error getting YouTube account:", error);
      return null;
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}