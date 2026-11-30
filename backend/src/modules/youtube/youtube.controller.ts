import {
  type Request,
  type Response,
  type NextFunction,
  type RequestHandler,
} from "express";
import { YouTubeService } from "./youtube.service.js";
import { YouTubeOAuth } from "./youtube.oauth.js";
import { logger } from "../../utils/logger.js";
import { config } from "../../config/index.js";
import { VideoUploadSchema, AnalyticsSchema } from "./youtube.types.js";
import { isYouTubeSessionUrl } from "./youtube.session-url.js";

const youtubeService = new YouTubeService();
const youtubeOAuth = new YouTubeOAuth();

// YouTube API response types
interface YouTubeChannelResponse {
  items: Array<{
    id: string;
    snippet: {
      title: string;
      customUrl?: string;
      thumbnails?: {
        default?: {
          url: string;
        };
      };
    };
    statistics: {
      subscriberCount?: string;
    };
  }>;
}

export class YouTubeController {
  /**
   * GET /youtube/connect
   * Starts YouTube OAuth flow
   */
  connect: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      // Avval ulangan bo'lsa va refresh_token saqlangan bo'lsa — Google
      // rozilik ekranini QAYTA ko'rsatmasdan jim o'tamiz. Yangi ulashda esa
      // 'consent' talab qilinadi, aks holda Google refresh_token umuman bermaydi.
      const existingAccount = await youtubeService.getYouTubeAccount(user.id);
      const forceConsent = !existingAccount?.refresh_token;

      const state = youtubeOAuth.generateState(user.id);
      const authUrl = youtubeOAuth.getAuthorizationUrl(state, forceConsent);

      res.status(200).json({
        success: true,
        data: {
          authUrl,
          state,
        },
      });
    } catch (error) {
      logger.error("YouTube connect error:", error);
      next(error);
    }
  };

  /**
   * GET /youtube/callback
   * YouTube OAuth callback
   */
  callback: RequestHandler = async (
    req: Request,
    res: Response,
    _next: NextFunction,
  ): Promise<void> => {
    try {
      const { code, state } = req.query;

      if (!code || typeof code !== "string") {
        logger.error("YouTube callback: missing authorization code");
        res.redirect(
          `${config.frontendUrl}/dashboard?youtube=error&reason=no_code`,
        );
        return;
      }

      if (!state || typeof state !== "string") {
        logger.error("YouTube callback: missing state parameter");
        res.redirect(
          `${config.frontendUrl}/dashboard?youtube=error&reason=no_state`,
        );
        return;
      }

      const stateData = youtubeOAuth.verifyState(state);
      if (!stateData) {
        logger.error("YouTube callback: invalid or expired state");
        res.redirect(
          `${config.frontendUrl}/dashboard?youtube=error&reason=invalid_state`,
        );
        return;
      }

      const { userId } = stateData;

      const tokens = await youtubeOAuth.getTokens(code);
      const channelInfo = await this.getChannelInfo(tokens.access_token);

      // Silent (prompt=consent siz) oqimda Google yangi refresh_token bermaydi —
      // avval saqlanganini yo'qotib yubormaymiz.
      const previousAccount = await youtubeService.getYouTubeAccount(userId);
      const refreshToken = tokens.refresh_token || previousAccount?.refresh_token || "";

      await youtubeService.saveYouTubeAccount(userId, channelInfo, {
        access_token: tokens.access_token,
        refresh_token: refreshToken,
        expires_in: tokens.expires_in,
      });

      logger.info(
        `YouTube connected successfully for user ${userId}: ${channelInfo.name}`,
      );

      res.redirect(`${config.frontendUrl}/dashboard?youtube=connected`);
    } catch (error) {
      logger.error("YouTube callback error:", error);
      res.redirect(
        `${config.frontendUrl}/dashboard?youtube=error&reason=callback_failed`,
      );
    }
  };

  /**
   * GET /youtube/channel
   * Get connected channel information
   */
  getChannel: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const account = await youtubeService.getYouTubeAccount(user.id);

      if (!account) {
        res.status(404).json({
          success: false,
          message: "No YouTube account connected",
        });
        return;
      }

      if (account.token_expiry && new Date(account.token_expiry) < new Date()) {
        try {
          const newTokens = await youtubeOAuth.refreshAccessToken(
            account.refresh_token,
          );
          await youtubeService.refreshAccessToken(
            user.id,
            account.refresh_token,
            {
              access_token: newTokens.access_token,
              expires_in: newTokens.expires_in,
            },
          );

          const updatedAccount = await youtubeService.getYouTubeAccount(
            user.id,
          );
          if (updatedAccount) {
            res.status(200).json({
              success: true,
              data: {
                channelId: updatedAccount.channel_id,
                channelName: updatedAccount.channel_name,
                channelHandle: updatedAccount.channel_handle,
                thumbnail: updatedAccount.thumbnail,
                subscriberCount: updatedAccount.subscriber_count,
                connectedAt: updatedAccount.connected_at,
                tokenExpiry: updatedAccount.token_expiry,
              },
            });
            return;
          }
        } catch (error) {
          logger.error("Error refreshing YouTube token:", error);
          // YouTube refresh tokeni bekor qilingan (invalid_grant) — bu app
          // sessiyasi bilan bog'liq emas. 401 qaytarsak, frontend uni app
          // sessiyasi o'lgan deb bilib, foydalanuvchini tashlab yuboradi.
          // Shuning uchun 440 (reconnect kerak) qaytaramiz.
          res.status(440).json({
            success: false,
            message: "YouTube token expired. Please reconnect.",
          });
          return;
        }
      }

      res.status(200).json({
        success: true,
        data: {
          channelId: account.channel_id,
          channelName: account.channel_name,
          channelHandle: account.channel_handle,
          thumbnail: account.thumbnail,
          subscriberCount: account.subscriber_count,
          connectedAt: account.connected_at,
          tokenExpiry: account.token_expiry,
        },
      });
    } catch (error) {
      logger.error("Error getting YouTube channel:", error);
      next(error);
    }
  };

  /**
   * POST /youtube/disconnect
   * Disconnect YouTube account
   */
  disconnect: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const account = await youtubeService.getYouTubeAccount(user.id);

      if (!account) {
        res.status(404).json({
          success: false,
          message: "No YouTube account connected",
        });
        return;
      }

      await youtubeService.disconnectYouTube(user.id);

      res.status(200).json({
        success: true,
        message: "YouTube account disconnected successfully",
      });
    } catch (error) {
      logger.error("Error disconnecting YouTube:", error);
      next(error);
    }
  };

  /**
   * POST /youtube/upload/session
   *
   * Resumable yuklash sessiyasini ochish. Backend faqat metadata bilan
   * sessiya ochadi va session URL'ni qaytaradi — videoning o'zi brauzerdan
   * to'g'ridan-to'g'ri Google serverlariga PUT qilib yuklanadi. Bu:
   *  - videodan ikki marta o'tishni (brauzer→backend→YouTube) yo'q qiladi,
   *  - Cloudflare 100s proxy timeoutiga tushmaydi,
   *  - real progress va uzilgan joydan davom etish imkonini beradi.
   */
  startUploadSession: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      // Input validation and sanitization
      let title = req.body.title || "";
      let description = req.body.description || "";

      // Sanitize HTML tags
      title = title.replace(/<[^>]*>?/gm, "");
      description = description.replace(/<[^>]*>?/gm, "");

      if (title.length > 100) {
        res
          .status(400)
          .json({ success: false, message: "Title too long (max 100 characters)" });
        return;
      }

      if (description.length > 5000) {
        res.status(400).json({
          success: false,
          message: "Description too long (max 5000 characters)",
        });
        return;
      }

      req.body.title = title;
      req.body.description = description;

      const validatedData = VideoUploadSchema.parse(req.body);

      const fileSize = Number(req.body.fileSize);
      const contentType = String(req.body.contentType || "");

      if (!Number.isInteger(fileSize) || fileSize <= 0) {
        res.status(400).json({
          success: false,
          message: "fileSize (bytes) is required",
        });
        return;
      }

      // YouTube'da maksimal fayl hajmi ~256 GB
      if (fileSize > 256 * 1024 * 1024 * 1024) {
        res.status(400).json({
          success: false,
          message: "Video file is too large (max 256 GB)",
        });
        return;
      }

      if (!contentType.startsWith("video/") && contentType !== "application/octet-stream") {
        res.status(400).json({
          success: false,
          message: "Invalid video content type",
        });
        return;
      }

      const result = await youtubeService.createResumableSession(
        user.id,
        {
          ...validatedData,
          description: validatedData.description || "",
        },
        fileSize,
        contentType,
      );

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error("Error starting upload session:", error);
      next(error);
    }
  };

  /**
   * POST /youtube/upload/session-status
   * Brauzer barcha chunk'larni PUT qilgandan keyin yuklash yakunlanganini
   * tasdiqlash (Google final chunk uchun 201 + video resursini qaytaradi,
   * lekin alohida tekshirish ham kerak — oxirgi PUT javobi brauzerda yo'qolishi mumkin).
   */
  checkUploadSession: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const sessionUrl = String(req.body.sessionUrl || "");

      // SSRF himoyasi: faqat Google upload sessiya URL'lari qabul qilinadi
      if (!isYouTubeSessionUrl(sessionUrl)) {
        res.status(400).json({
          success: false,
          message: "Invalid session URL",
        });
        return;
      }

      const fileSize = Number(req.body.fileSize);

      const result = await youtubeService.getResumableSessionStatus(
        user.id,
        sessionUrl,
        Number.isInteger(fileSize) && fileSize > 0 ? fileSize : undefined,
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error("Error checking upload session:", error);
      next(error);
    }
  };

  /**
   * POST /youtube/analytics
   * Get YouTube analytics
   */
  getAnalytics: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const validatedData = AnalyticsSchema.parse(req.body);

      const result = await youtubeService.getAnalytics(user.id, validatedData);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error("Error getting analytics:", error);
      next(error);
    }
  };

  /**
   * GET /youtube/stats
   * Get channel statistics (views, subscribers, videos)
   */
  getStats: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const stats = await youtubeService.getChannelStats(user.id);

      // Frontend kutgan formatga moslashtiramiz
      res.status(200).json({
        success: true,
        data: {
          subscriberCount: stats.subscribers,
          viewCount: stats.views,
          videoCount: stats.videos,
        },
      });
    } catch (error) {
      logger.error("Error getting channel stats:", error);
      next(error);
    }
  };

  /**
   * GET /youtube/videos
   * Get list of videos from channel
   */
  getVideos: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const maxResults = parseInt((req.query.maxResults as string) || "10", 10);
      const videos = await youtubeService.getVideos(user.id, maxResults);

      res.status(200).json({
        success: true,
        data: videos,
      });
    } catch (error) {
      logger.error("Error getting videos:", error);
      next(error);
    }
  };

  /**
   * Private method to get channel info from YouTube API
   */
  private async getChannelInfo(accessToken: string): Promise<{
    id: string;
    name: string;
    handle: string | null;
    thumbnail: string | null;
    subscriberCount: number;
  }> {
    const response = await fetch(
      "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    );

    if (!response.ok) {
      const error = (await response.json()) as { error?: { message?: string } };
      logger.error("YouTube API error:", error);
      throw new Error("Failed to fetch channel information");
    }

    const data = (await response.json()) as YouTubeChannelResponse;

    if (!data.items || data.items.length === 0) {
      throw new Error("No YouTube channel found for this account");
    }

    const channel = data.items[0];
    const snippet = channel.snippet;
    const statistics = channel.statistics;

    return {
      id: channel.id,
      name: snippet.title,
      handle: snippet.customUrl || null,
      thumbnail: snippet.thumbnails?.default?.url || null,
      subscriberCount: parseInt(statistics.subscriberCount || "0", 10),
    };
  }
}