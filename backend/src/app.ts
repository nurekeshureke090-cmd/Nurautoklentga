import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { youtubeCookieContext } from "./modules/youtube/youtube.cookie-store.js";
import passport from "passport";
import authRoutes from "./modules/auth/auth.routes.js";
import youtubeRoutes from "./modules/youtube/youtube.routes.js";
import researchRoutes from "./modules/research/research.routes.js";
import aiRoutes from "./modules/ai/ai.routes.js";
import videoIdeasRoutes from "./modules/video-ideas/video-ideas.routes.js";
import scriptRoutes from "./modules/script/script.routes.js";
import thumbnailRoutes from "./modules/thumbnail/thumbnail.routes.js";
import supportRoutes from "./modules/support/support.routes.js";
import imageRoutes from "./modules/image/image.routes.js";
import audioRoutes from "./modules/audio/audio.routes.js";
import videoRoutes from "./modules/video/video.routes.js";
import modelSettingsRoutes from "./modules/model-settings/model-settings.routes.js";
import settingsRoutes from "./modules/settings/settings.routes.js";
import { JobsService } from "./modules/jobs/jobs.service.js";
import { createJobsRouter } from "./modules/jobs/jobs.routes.js";
import { AudioService } from "./modules/audio/audio.service.js";
import { ImageService } from "./modules/image/image.service.js";
import { VideoService } from "./modules/video/video.service.js";
import { GeminiClient, aiProviders } from "./modules/ai/gemini.client.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { setupSwagger } from "./swagger/swagger.js";
import { logger } from "./utils/logger.js";
import { isGuestModeEnabled, isGoogleLoginEnabled } from "./modules/auth/guest-mode.js";
import { getDatabaseSafe } from "./database/resilient.js";

export function createApp(): Express {
  const app: Express = express();

  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  const rateLimitMemory = new Map<string, { count: number, resetTime: number }>();
  const rateLimiter = (limit: number, windowMs: number) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const now = Date.now();
      let record = rateLimitMemory.get(ip);
      if (!record || record.resetTime < now) {
        record = { count: 0, resetTime: now + windowMs };
      }
      record.count += 1;
      rateLimitMemory.set(ip, record);
      if (record.count > limit) {
        res.status(429).json({ error: 'Too many requests, please try again later.' });
        return;
      }
      next();
    };
  };

  const generalLimiter = rateLimiter(100, 60 * 1000);
  const youtubeUploadLimiter = rateLimiter(10, 60 * 1000);

  app.use(generalLimiter);
  // CSRF middleware olib tashlandi: API Bearer token bilan himoyalangan
  // (CSRF-immune), cookie esa SameSite=lax. Ikki tomonlama CSRF token
  // frontend uchun ishlamaydi (httpOnly cookie o'qib bo'lmaydi).
  //
  // YouTube yuklash endi resumable modelda: brauzer video faylni to'g'ridan-to'g'ri
  // Google serverlariga PUT qiladi (videodan ikki marta o'tmaydi, Cloudflare
  // 100s timeoutiga tushmaydi). Sessiya URL normalizatsiyasi: youtube.session-url.ts

  // CORS — ruxsat etilgan domenlar.
  // Yangi frontend domeni (masalan Vercel) qo'shilsa: CORS_ORIGINS env
  // o'zgaruvchisiga vergul bilan ajratib yoziladi, kodni o'zgartirish shart emas.
  const corsOrigins = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: [
        "https://pyksel.com.uz",
        "https://www.pyksel.com.uz",
        "http://localhost:3000",
        "http://localhost:5173",
        ...corsOrigins,
      ],
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH", "HEAD"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Requested-With",
        // Frontend hali ham yuboradi (server CSRF middleware'siz ham preflight o'tsin)
        "X-CSRF-Token",
        "X-YouTube-Access-Token",
        "Accept",
        "Origin",
        "Range",
      ],
      exposedHeaders: ["Content-Range", "Accept-Ranges", "Content-Length"],
      maxAge: 86400,
    }),
  );

  app.use(passport.initialize());
  app.use("/storage", express.static("storage"));

  // ── Fon navbati: uzun generatsiyalar (Cloudflare 100s timeout chetlab o'tiladi) ──
  // Serverless muhitda SQLite bo'lmasligi mumkin — u holda navbat o'chadi, qolgan API ishlaydi.
  const jobsDb = getDatabaseSafe();
  const jobsService = jobsDb ? new JobsService(jobsDb) : null;

  const jobGemini = new GeminiClient({
    apiKey: process.env.GEMINI_API_KEY || "",
    model: process.env.IMAGE_MODEL || "gemini-2.5-flash-image",
  });

  const jobAudio = new AudioService();
  const jobImage = new ImageService(jobGemini);
  const jobVideo = new VideoService();

  if (jobsService) {
  jobsService.registerRunner("audio", async (payload, onProgress) => {
    const p = payload as { script: any; voice?: string; language?: any; rate?: string; volume?: string; pitch?: string };
    if (!p.script?.structure) throw new Error("Script structure is required");
    return jobAudio.generateVoiceoverFromScript(
      { script: p.script, voice: p.voice, language: p.language, rate: p.rate, volume: p.volume, pitch: p.pitch },
      onProgress
    );
  });

  jobsService.registerRunner("image", async (payload, onProgress) => {
    const p = payload as any;
    if (!p.script?.structure) throw new Error("Script structure is required");
    return jobImage.generateImages(
      { script: p.script, research: p.research, analysis: p.analysis, shotsPerPart: p.shotsPerPart },
      onProgress
    );
  });

  jobsService.registerRunner("video", async (payload, onProgress) => {
    const p = payload as any;
    if (!p.parts?.length) throw new Error("Parts are required");
    return jobVideo.generateVideo(p, onProgress);
  });

  app.use("/jobs", createJobsRouter(jobsService));
  }

  /**
   * Diagnostika: qaysi env kalitlari serverda bor (qiymatlari KO'RSATILMAYDI).
   * Frontend shu orqali "server oqimi tayyormi" ni biladi.
   */
  app.get("/capabilities", (_req: Request, res: Response): void => {
    const has = (k: string) => Boolean(process.env[k] && process.env[k]!.trim());
    res.status(200).json({
      success: true,
      data: {
        runtime: process.env.VERCEL ? "serverless" : "node",
        database: Boolean(getDatabaseSafe()),
        googleOAuth: has("GOOGLE_CLIENT_ID") && has("GOOGLE_CLIENT_SECRET"),
        /**
         * YouTube kanalini server orqali ulash faqat ikkala kalit bilan ishlaydi:
         * client ID (ruxsat so'rash) + client secret (kodni tokenga almashtirish).
         * Brauzer oqimi uchun esa faqat client ID yetarli.
         */
        youtubeServerOAuth: has("GOOGLE_CLIENT_ID") && has("GOOGLE_CLIENT_SECRET"),
        googleClientId: has("GOOGLE_CLIENT_ID"),
        gemini: has("GEMINI_API_KEY"),
        geminiKeys: aiProviders().geminiKeys,
        freeAiUrl: has("FREE_AI_URL"),
        freeAiPreset: aiProviders().freeAiPreset,
        aiText: has("GEMINI_API_KEY") || has("GROQ_API_KEY") || process.env.FREE_TEXT_FALLBACK !== "false",
        imageFree: true,
        groq: has("GROQ_API_KEY"),
        youtubeApiKey: has("YOUTUBE_API_KEY"),
        guestMode: isGuestModeEnabled(),
        googleLogin: isGoogleLoginEnabled(),
        ffmpeg: false,
        tmpOnly: true,
        version: "1.0.0",
      },
    });
  });

  // Swagger
  setupSwagger(app);

  // Health check (inline)
  app.get("/health", (_req: Request, res: Response): void => {
    res.status(200).json({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || "development",
      memory: process.memoryUsage(),
      version: process.version,
    });
  });

  app.get("/", (_req: Request, res: Response): void => {
    res.status(200).json({
      message: "NurAuto API Server",
      version: "1.0.0",
      documentation: "/api-docs",
      endpoints: {
        auth: {
          google: "/auth/google",
          googleCallback: "/auth/google/callback",
          me: "/auth/me",
          refresh: "/auth/refresh",
          logout: "/auth/logout",
        },
        youtube: {
          connect: "/youtube/connect",
          callback: "/youtube/callback",
          channel: "/youtube/channel",
          stats: "/youtube/stats",
          videos: "/youtube/videos",
          upload: "/youtube/upload",
          analytics: "/youtube/analytics",
          disconnect: "/youtube/disconnect",
        },
        research: {
          niches: "/research/niches",
          analyze: "/research/analyze",
        },
        ai: {
          analyze: "/ai/analyze",
        },
        videoIdeas: {
          generate: "/video-ideas/generate",
        },
        script: {
          generate: "/script/generate",
        },
        thumbnail: {
          generate: "/thumbnail/generate",
        },
        image: {
          generate: "/image/generate",
        },
        support: {
          contact: "/support/contact",
          clientError: "/support/client-error",
        },
        health: "/health",
      },
    });
  });

  // Baza yo'q bo'lsa (Vercel) — ulangan YouTube kanali shifrlangan cookie'da;
  // /youtube ham, /research kabi boshqa modullar ham uni ko'rishi uchun global.
  app.use(youtubeCookieContext);
  app.use("/auth", authRoutes);
  app.use("/youtube/upload", youtubeUploadLimiter);
  app.use("/youtube", youtubeRoutes);
  app.use("/research", researchRoutes);
  app.use("/ai", aiRoutes);
  app.use("/video-ideas", videoIdeasRoutes);
  app.use("/script", scriptRoutes);
  app.use("/thumbnail", thumbnailRoutes);
  app.use("/support", supportRoutes);
  app.use("/settings", settingsRoutes);
  app.use("/image", imageRoutes);
  app.use("/audio", audioRoutes);
  app.use("/video", videoRoutes);
  app.use("/model-settings", modelSettingsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  logger.info("Application initialized successfully");

  return app;
}
