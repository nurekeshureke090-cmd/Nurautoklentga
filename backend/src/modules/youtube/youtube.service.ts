import { youtubeQueries } from "../../database/queries.js";
import {
  type YouTubeAccount,
  type YouTubeChannelInfo,
  type VideoUploadOptions,
  type ResumableSessionResponse,
  type AnalyticsOptions,
  type AnalyticsResponse,
  type ChannelAnalysisInput,
  type ChannelAnalysisResult,
} from "./youtube.types.js";
import { logger } from "../../utils/logger.js";
import { youtubeOAuth } from "./youtube.oauth.js";
import {
  cookieStoreActive,
  getCookieAccount,
  setCookieAccount,
} from "./youtube.cookie-store.js";

export class YouTubeService {
  /** Ulangan hisob, tokeni yangilangan holda; ulanmagan bo'lsa null */
  async getFreshAccount(userId: number): Promise<YouTubeAccount | null> {
    if (!(await this.getYouTubeAccount(userId))) return null;
    return this.ensureFreshAccount(userId);
  }

  /** Token muddati tugagan/yaqin bo'lsa refresh qilib, yangi account qaytaradi */
  private async ensureFreshAccount(userId: number): Promise<YouTubeAccount> {
    const account = await this.getYouTubeAccount(userId);
    if (!account) {
      throw new Error("No YouTube account connected");
    }

    const expired =
      !account.token_expiry || new Date(account.token_expiry) <= new Date();
    if (!expired) return account;

    if (!account.refresh_token) {
      throw new Error("YouTube token expired. Please reconnect.");
    }

    try {
      const newTokens = await youtubeOAuth.refreshAccessToken(
        account.refresh_token,
      );
      await this.refreshAccessToken(userId, account.refresh_token, {
        access_token: newTokens.access_token,
        expires_in: newTokens.expires_in,
      });
    } catch (error) {
      // refresh_token bekor qilingan (invalid_grant) — qayta ulash kerak
      logger.error("YouTube token refresh failed:", error);
      throw new Error("YouTube token expired. Please reconnect.");
    }
    logger.info(`YouTube token auto-refreshed for user ${userId}`);

    const refreshed = await this.getYouTubeAccount(userId);
    if (!refreshed) throw new Error("No YouTube account connected");
    return refreshed;
  }

  async saveYouTubeAccount(
    userId: number,
    channelInfo: YouTubeChannelInfo,
    tokens: {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    },
  ): Promise<YouTubeAccount> {
    try {
      const tokenExpiry = tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
        : null;

      // Baza yo'q (Vercel) — hisob shifrlangan cookie'da saqlanadi
      if (cookieStoreActive()) {
        const now = new Date().toISOString();
        const previous = getCookieAccount(userId);
        const account: YouTubeAccount = {
          id: previous?.id ?? 1,
          user_id: userId,
          channel_id: channelInfo.id,
          channel_name: channelInfo.name,
          channel_handle: channelInfo.handle || null,
          thumbnail: channelInfo.thumbnail || null,
          subscriber_count: channelInfo.subscriberCount || 0,
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          token_expiry: tokenExpiry,
          connected_at: previous?.connected_at ?? now,
          updated_at: now,
        };
        setCookieAccount(account);
        logger.info(`YouTube account saved (cookie) for user ${userId}: ${channelInfo.name}`);
        return account;
      }

      // Check if account already exists for this user
      const existingAccount = youtubeQueries.findByUserId.get(userId) as
        | YouTubeAccount
        | undefined;

      if (existingAccount) {
        // Update existing account
        youtubeQueries.updateTokens.run(
          tokens.access_token,
          tokens.refresh_token,
          tokenExpiry,
          userId,
        );

        youtubeQueries.update.run(
          channelInfo.name,
          channelInfo.handle || null,
          channelInfo.thumbnail || null,
          channelInfo.subscriberCount || 0,
          userId,
        );

        const updatedAccount = youtubeQueries.findByUserId.get(userId) as
          | YouTubeAccount
          | undefined;
        if (updatedAccount) {
          logger.info(
            `YouTube account updated for user ${userId}: ${channelInfo.name}`,
          );
          return updatedAccount;
        }
      }

      // Create new account
      youtubeQueries.create.run(
        userId,
        channelInfo.id,
        channelInfo.name,
        channelInfo.handle,
        channelInfo.thumbnail,
        channelInfo.subscriberCount,
        tokens.access_token,
        tokens.refresh_token,
        tokenExpiry,
      );

      const account = youtubeQueries.findByUserId.get(userId) as
        | YouTubeAccount
        | undefined;

      if (!account) {
        throw new Error("Failed to save YouTube account");
      }

      logger.info(
        `YouTube account saved for user ${userId}: ${channelInfo.name}`,
      );
      return account;
    } catch (error) {
      logger.error("Error saving YouTube account:", error);
      throw new Error("Failed to save YouTube account");
    }
  }

  async getYouTubeAccount(userId: number): Promise<YouTubeAccount | null> {
    try {
      if (cookieStoreActive()) return getCookieAccount(userId);
      const account = youtubeQueries.findByUserId.get(userId) as
        | YouTubeAccount
        | undefined;
      return account || null;
    } catch (error) {
      logger.error("Error getting YouTube account:", error);
      return null;
    }
  }

  async updateYouTubeAccount(
    userId: number,
    channelInfo: Partial<YouTubeChannelInfo>,
  ): Promise<YouTubeAccount | null> {
    try {
      if (cookieStoreActive()) {
        const current = getCookieAccount(userId);
        if (!current) return null;
        const next: YouTubeAccount = {
          ...current,
          channel_name: channelInfo.name ?? current.channel_name,
          channel_handle: channelInfo.handle ?? current.channel_handle,
          thumbnail: channelInfo.thumbnail ?? current.thumbnail,
          subscriber_count: channelInfo.subscriberCount ?? current.subscriber_count,
          updated_at: new Date().toISOString(),
        };
        setCookieAccount(next);
        return next;
      }
      youtubeQueries.update.run(
        channelInfo.name,
        channelInfo.handle || null,
        channelInfo.thumbnail || null,
        channelInfo.subscriberCount || 0,
        userId,
      );

      return await this.getYouTubeAccount(userId);
    } catch (error) {
      logger.error("Error updating YouTube account:", error);
      throw new Error("Failed to update YouTube account");
    }
  }

  async updateTokens(
    userId: number,
    tokens: {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    },
  ): Promise<void> {
    try {
      const tokenExpiry = tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
        : null;

      if (cookieStoreActive()) {
        const current = getCookieAccount(userId);
        if (current) {
          setCookieAccount({
            ...current,
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            token_expiry: tokenExpiry,
            updated_at: new Date().toISOString(),
          });
        }
        return;
      }

      youtubeQueries.updateTokens.run(
        tokens.access_token,
        tokens.refresh_token,
        tokenExpiry,
        userId,
      );

      logger.info(`Tokens updated for YouTube account ${userId}`);
    } catch (error) {
      logger.error("Error updating tokens:", error);
      throw new Error("Failed to update tokens");
    }
  }

  async disconnectYouTube(userId: number): Promise<void> {
    try {
      if (cookieStoreActive()) {
        if (getCookieAccount(userId)) setCookieAccount(null);
        return;
      }
      youtubeQueries.deleteByUserId.run(userId);
      logger.info(`YouTube account disconnected for user ${userId}`);
    } catch (error) {
      logger.error("Error disconnecting YouTube:", error);
      throw new Error("Failed to disconnect YouTube");
    }
  }

  async refreshAccessToken(
    userId: number,
    currentRefreshToken: string,
    newTokens: {
      access_token: string;
      expires_in: number;
    },
  ): Promise<void> {
    try {
      const tokenExpiry = newTokens.expires_in
        ? new Date(Date.now() + newTokens.expires_in * 1000).toISOString()
        : null;

      if (cookieStoreActive()) {
        const current = getCookieAccount(userId);
        if (current) {
          setCookieAccount({
            ...current,
            access_token: newTokens.access_token,
            refresh_token: currentRefreshToken,
            token_expiry: tokenExpiry,
            updated_at: new Date().toISOString(),
          });
        }
        return;
      }

      youtubeQueries.updateTokens.run(
        newTokens.access_token,
        currentRefreshToken,
        tokenExpiry,
        userId,
      );

      logger.info(`Access token refreshed for YouTube account ${userId}`);
    } catch (error) {
      logger.error("Error refreshing access token:", error);
      throw new Error("Failed to refresh access token");
    }
  }

  // ── 📹 Resumable video upload (session URL model) ──────────────────────────

  /**
   * Resumable yuklash sessiyasini ochish.
   *
   * Backend faqat metadata + token bilan sessiya ochadi va session URL'ni
   * qaytaradi. Videoning o'zi brauzerdan TO'G'RIDAN-TO'G'RI Google
   * serverlariga PUT qilib yuklanadi (chunked, resumable) — shu tufayli
   * videodan ikki marta o'tmaydi, Cloudflare 100s timeout va 100 MB multer
   * limiti aylanib o'tiladi.
   */
  async createResumableSession(
    userId: number,
    options: VideoUploadOptions,
    fileSize: number,
    contentType: string,
  ): Promise<ResumableSessionResponse> {
    try {
      const account = await this.ensureFreshAccount(userId);

      const metadata = {
        snippet: {
          title: options.title,
          description: options.description || "",
          tags: options.tags || [],
          categoryId: options.categoryId || "22",
          defaultLanguage: options.language || "en",
        },
        status: {
          privacyStatus: options.privacyStatus || "public",
          madeForKids: options.madeForKids || false,
        },
      };

      const response = await fetch(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${account.access_token}`,
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Length": String(fileSize),
            "X-Upload-Content-Type": contentType,
          },
          body: JSON.stringify(metadata),
        },
      );

      if (!response.ok) {
        const error = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        logger.error("YouTube resumable session error:", error);
        throw new Error(
          `Failed to start upload session: ${error.error?.message || "Unknown error"}`,
        );
      }

      const sessionUrl = response.headers.get("location");
      if (!sessionUrl) {
        throw new Error("YouTube did not return a resumable session URL");
      }

      logger.info(
        `Resumable upload session created for user ${userId} (${(fileSize / 1024 / 1024).toFixed(1)} MB)`,
      );

      // URL'ni aynan (verbatim) qaytaramiz — Google Location header'idagi barcha
      // parametrlar keyingi PUT so'rovlarida saqlanishi shart.
      return { sessionUrl };
    } catch (error) {
      logger.error("Error creating resumable upload session:", error);
      throw error;
    }
  }

  /**
   * Sessiya holati: brauzer PUT tugatgandan so'ng videoni ro'yxatdan o'tkazish
   * uchun ishlatiladi. Google final chunk uchun 201 + video resursini qaytaradi.
   */
  async getResumableSessionStatus(
    userId: number,
    sessionUrl: string,
    totalBytes?: number,
  ): Promise<{
    status: "completed" | "pending";
    video?: ResumableSessionResponse["video"];
  }> {
    try {
      const account = await this.ensureFreshAccount(userId);

      const response = await fetch(sessionUrl, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${account.access_token}`,
          "Content-Range": totalBytes
            ? `bytes */${totalBytes}`
            : "bytes */*",
        },
      });

      if (response.status === 201 || response.status === 200) {
        const data = (await response.json()) as any;
        return {
          status: "completed",
          video: {
            id: data.id,
            title: data.snippet?.title ?? "",
            description: data.snippet?.description ?? "",
            url: `https://www.youtube.com/watch?v=${data.id}`,
            thumbnail: data.snippet?.thumbnails?.default?.url ?? "",
            uploadDate: data.snippet?.publishedAt ?? "",
            privacyStatus: data.status?.privacyStatus ?? "public",
          },
        };
      }

      if (response.status === 308) {
        return { status: "pending" };
      }

      const error = (await response.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      throw new Error(
        error.error?.message || `Upload session check failed (${response.status})`,
      );
    } catch (error) {
      logger.error("Error checking resumable session:", error);
      throw error;
    }
  }

  /**
   * Videoga oblojka (custom thumbnail) qo'yish.
   *
   * YouTube buni video yuklangandan KEYIN alohida so'rov bilan qabul qiladi —
   * resumable yuklash metadatasiga sig'maydi. Shuning uchun yuklash tugagach
   * alohida chaqiriladi.
   *
   * Talablar: kanal tasdiqlangan bo'lishi kerak (aks holda Google 403 beradi),
   * rasm 2 MB dan kichik, JPEG/PNG.
   */
  async setThumbnail(
    userId: number,
    videoId: string,
    image: Buffer,
    contentType = "image/jpeg",
  ): Promise<{ ok: boolean; message?: string }> {
    try {
      const account = await this.ensureFreshAccount(userId);

      if (image.byteLength > 2 * 1024 * 1024) {
        return { ok: false, message: "Oblojka 2 MB dan katta — YouTube qabul qilmaydi" };
      }

      const response = await fetch(
        `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${account.access_token}`,
            "Content-Type": contentType,
            "Content-Length": String(image.byteLength),
          },
          body: new Uint8Array(image),
        },
      );

      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as {
          error?: { message?: string; errors?: Array<{ reason?: string }> };
        };
        const reason = err.error?.errors?.[0]?.reason ?? "";

        // Eng keng tarqalgan sabab — kanal tasdiqlanmagan
        const message =
          reason === "forbidden" || response.status === 403
            ? "Oblojka qo'yilmadi: kanal tasdiqlanmagan bo'lishi mumkin (youtube.com/verify)"
            : err.error?.message || `Oblojka yuklanmadi (${response.status})`;

        logger.warn("Thumbnail set failed", { videoId, status: response.status, reason });
        return { ok: false, message };
      }

      logger.info("Thumbnail set", { videoId });
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      logger.error("Thumbnail set error:", { videoId, error: message });
      return { ok: false, message };
    }
  }

  // ── 📊 Analytics Methods ──────────────────────────────────────────────────

  async getAnalytics(
    userId: number,
    options: AnalyticsOptions,
  ): Promise<AnalyticsResponse> {
    try {
      const account = await this.ensureFreshAccount(userId);

      // Build query parameters
      const params = new URLSearchParams({
        startDate: options.startDate,
        endDate: options.endDate,
        ids: `channel==${account.channel_id}`,
        metrics: options.metrics.join(","),
      });

      if (options.dimensions && options.dimensions.length > 0) {
        params.append("dimensions", options.dimensions.join(","));
      }

      if (options.filters) {
        params.append("filters", options.filters);
      }

      const response = await fetch(
        `https://youtubeanalytics.googleapis.com/v2/reports?${params.toString()}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${account.access_token}`,
          },
        },
      );

      if (!response.ok) {
        const error = (await response.json()) as {
          error?: { message?: string };
        };
        logger.error("YouTube Analytics error:", error);
        throw new Error(
          `Analytics failed: ${error.error?.message || "Unknown error"}`,
        );
      }

      const data = (await response.json()) as AnalyticsResponse;
      logger.info(`Analytics data retrieved for user ${userId}`);

      return data;
    } catch (error) {
      logger.error("Error getting analytics:", error);
      throw error;
    }
  }

  // Get channel statistics (views, subscribers, videos)
  async getChannelStats(userId: number): Promise<{
    views: number;
    subscribers: number;
    videos: number;
    channelName: string;
  }> {
    try {
      const account = await this.ensureFreshAccount(userId);

      const response = await fetch(
        `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${account.channel_id}`,
        {
          headers: {
            Authorization: `Bearer ${account.access_token}`,
          },
        },
      );

      if (!response.ok) {
        const error = (await response.json()) as {
          error?: { message?: string };
        };
        logger.error("YouTube channel stats error:", error);
        throw new Error(
          `Failed to get channel stats: ${error.error?.message || "Unknown error"}`,
        );
      }

      const data = (await response.json()) as any;
      const stats = data.items[0]?.statistics || {};

      return {
        views: parseInt(stats.viewCount || "0", 10),
        subscribers: parseInt(stats.subscriberCount || "0", 10),
        videos: parseInt(stats.videoCount || "0", 10),
        channelName: account.channel_name,
      };
    } catch (error) {
      logger.error("Error getting channel stats:", error);
      throw error;
    }
  }

  // Get video list with full statistics (views, likes, comments, duration)
  async getVideos(userId: number, maxResults: number = 50): Promise<any[]> {
    try {
      const account = await this.ensureFreshAccount(userId);

      // YouTube search.list supports at most 50 results per request.
      const safeMaxResults = Math.max(1, Math.min(50, Math.floor(maxResults) || 50));
      // Step 1: search for the latest videos (returns snippet only)
      const searchResponse = await fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${account.channel_id}&maxResults=${safeMaxResults}&order=date&type=video`,
        {
          headers: {
            Authorization: `Bearer ${account.access_token}`,
          },
        },
      );

      if (!searchResponse.ok) {
        const error = (await searchResponse.json()) as {
          error?: { message?: string };
        };
        logger.error("YouTube videos error:", error);
        throw new Error(
          `Failed to get videos: ${error.error?.message || "Unknown error"}`,
        );
      }

      const searchData = (await searchResponse.json()) as any;
      const searchItems: any[] = searchData.items || [];

      if (searchItems.length === 0) {
        return [];
      }

      // Step 2: fetch full details with statistics (views, likes, comments)
      const videoIds = searchItems
        .map((item) => item?.id?.videoId)
        .filter(Boolean)
        .join(",");

      const detailsResponse = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${videoIds}`,
        {
          headers: {
            Authorization: `Bearer ${account.access_token}`,
          },
        },
      );

      if (!detailsResponse.ok) {
        const error = (await detailsResponse.json()) as {
          error?: { message?: string };
        };
        logger.error("YouTube video details error:", error);
        throw new Error(
          `Failed to get video details: ${error.error?.message || "Unknown error"}`,
        );
      }

      const detailsData = (await detailsResponse.json()) as any;
      const items: any[] = detailsData.items || [];

      return items.map((video) => {
        const snippet = video.snippet || {};
        const stats = video.statistics || {};
        const contentDetails = video.contentDetails || {};

        return {
          id: video.id,
          title: snippet.title || "",
          description: snippet.description || "",
          thumbnail:
            snippet.thumbnails?.high?.url ||
            snippet.thumbnails?.medium?.url ||
            snippet.thumbnails?.default?.url ||
            "",
          publishedAt: snippet.publishedAt || "",
          viewCount: parseInt(stats.viewCount || "0", 10),
          likeCount: parseInt(stats.likeCount || "0", 10),
          commentCount: parseInt(stats.commentCount || "0", 10),
          duration: this.formatDuration(contentDetails.duration || ""),
        };
      });
    } catch (error) {
      logger.error("Error getting videos:", error);
      throw error;
    }
  }

  // Convert ISO 8601 duration (PT1H2M3S) to readable format (1:02:03)
  private formatDuration(isoDuration: string): string {
    const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return "";
    const hours = match[1] ? parseInt(match[1], 10) : 0;
    const minutes = match[2] ? parseInt(match[2], 10) : 0;
    const seconds = match[3] ? parseInt(match[3], 10) : 0;

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds
        .toString()
        .padStart(2, "0")}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  /**
   * Kanal videosi statistikasi asosida AI tahlil: qaysi yo'nalishlar ishlaydi,
   * qaysi davomiylik optimal, keyingi qadamlar.
   */
  async analyzeChannel(
    gemini: { generateJSON: <T>(system: string, user: string, options?: any) => Promise<T> },
    input: ChannelAnalysisInput,
  ): Promise<ChannelAnalysisResult> {
    const videoLines = input.videos
      .map((v, i) => {
        const date = v.publishedAt ? new Date(v.publishedAt).toISOString().slice(0, 10) : '-';
        return `${i + 1}. "${v.title}" | ${v.viewCount} ko'rish | ${v.likeCount} layk | ${v.commentCount} izoh | ${v.duration || '-'} | ${date}`;
      })
      .join('\n');

    const systemPrompt = `Siz YouTube kanallarini tahlil qiluvchi professional konsultantsiz.
Faqat JSON qaytaring, boshqa matn yozmang. Javob o'zbek tilida bo'lsin.
Struktura:
{
  "summary": "kanal haqida 2-3 gap xulosa",
  "bestTopics": [{"topic": "...", "reason": "...", "confidence": 0.0, "suggestedTitle": "...", "keywords": ["..."]}],
  "workingPatterns": ["..."],
  "weakSpots": ["..."],
  "recommendedDuration": "masalan 5-7 daqiqa",
  "audience": "auditoriya tavsifi",
  "nextActions": ["..."]
}`;

    const userPrompt = `Kanal: ${input.channelName}
Obunachilar: ${input.subscriberCount.toLocaleString('en-US')}
Oxirgi videolar (sana, ko'rish, layk, izoh, davomiylik):
${videoLines || "(video yo'q)"}

Tanlash mumkin bo'lgan mavzu yo'nalishlari: ${input.topics.join(', ')}

Vazifa: 1) kanal hozir nima qilayotganini tahlil qil; 2) berilgan yo'nalishlardan 3 tasini eng mos deb tanla va sababini yoz (confidence 0-1); 3) ishlayotgan uslublar va zaif joylar; 4) tavsiya etilgan video davomiyligi; 5) 3-5 aniq keyingi qadam.
Har bir bestTopics elementi uchun kanal uslubiga mos video sarlavhasi (suggestedTitle) va 3-5 kalit so'z ber.`;

    const raw = await gemini.generateJSON<ChannelAnalysisResult>(systemPrompt, userPrompt, {
      temperature: 0.6,
      maxOutputTokens: 4096,
    });

    const clamp = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0.5));
    return {
      summary: String(raw?.summary ?? '').slice(0, 1200),
      bestTopics: (Array.isArray(raw?.bestTopics) ? raw.bestTopics : []).slice(0, 5).map((t) => ({
        topic: String(t?.topic ?? '').slice(0, 120),
        reason: String(t?.reason ?? '').slice(0, 600),
        confidence: clamp(Number(t?.confidence ?? 0.5)),
        suggestedTitle: String(t?.suggestedTitle ?? '').slice(0, 200),
        keywords: (Array.isArray(t?.keywords) ? t.keywords : []).map((k) => String(k).slice(0, 60)).slice(0, 6),
      })),
      workingPatterns: (Array.isArray(raw?.workingPatterns) ? raw.workingPatterns : []).map(String).slice(0, 8),
      weakSpots: (Array.isArray(raw?.weakSpots) ? raw.weakSpots : []).map(String).slice(0, 8),
      recommendedDuration: String(raw?.recommendedDuration ?? '5-7 daqiqa').slice(0, 60),
      audience: String(raw?.audience ?? '').slice(0, 600),
      nextActions: (Array.isArray(raw?.nextActions) ? raw.nextActions : []).map(String).slice(0, 8),
    };
  }
}
