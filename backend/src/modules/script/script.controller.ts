import { isAnimationNiche } from '../research/niche-label.js';
import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { clientForRequest, gatewaySelection, GatewayError } from '../ai/experiential.client.js';
import { freeTextFallbackEnabled, hasTextAiKey } from '../ai/ai-keys.js';
import { normalizeAnalysis } from '../ai/normalize-analysis.js';
import type { ScriptRequest } from './script.types.js';
import { ZodError } from 'zod';
import { ScriptService } from './script.service.js';
import { GeminiClient, AIProviderTimeout } from '../ai/gemini.client.js';
import { ScriptRequestSchema, WizardScriptSchema } from './script.types.js';
import { generateWizardScript } from './wizard-script.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { logger } from '../../utils/logger.js';
import { loadAudienceDirection } from '../youtube/channel-direction.service.js';

const geminiClient = new GeminiClient({
  apiKey: process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || '',
  model: process.env.MODEL || 'gemini-2.5-flash',
});

const scriptService = new ScriptService(geminiClient);
const settingsService = new SettingsService();

function finite(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Saved studio work is often missing fields the schema requires. Fill them instead of rejecting the script. */
function sanitizeScriptRequest(body: unknown): unknown {
  const source = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const research = source.research && typeof source.research === 'object' ? source.research as Record<string, unknown> : {};
  const videos = (Array.isArray(research.videos) ? research.videos : []).slice(0, 280).map((item) => {
    const video = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    return { ...video, title: String(video.title ?? '').slice(0, 1000), viewCount: finite(video.viewCount) };
  }).filter((video) => video.title);
  const competitors = (Array.isArray(research.competitors) ? research.competitors : []).slice(0, 100).map((item) => {
    const row = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    return { ...row, channelName: String(row.channelName ?? 'channel').slice(0, 300), averageViews: finite(row.averageViews), uploadFrequency: String(row.uploadFrequency ?? 'unknown').slice(0, 200) };
  });
  const manual = videos.length === 0;
  const idea = source.idea && typeof source.idea === 'object' ? source.idea as Record<string, unknown> : {};
  const analysis = source.analysis && typeof source.analysis === 'object' && !Array.isArray(source.analysis) ? source.analysis : {};
  const minutes = Number(source.durationMinutes);
  const languages: Record<string, string> = { en: 'en', english: 'en', uz: 'uz', ru: 'ru', es: 'es' };
  const language = languages[String(source.language ?? '').toLowerCase()];
  const nextResearch: Record<string, unknown> = {
    ...research,
    niche: String(research.niche ?? 'history').slice(0, 300) || 'history',
    language: String(research.language ?? 'en').slice(0, 40),
    videoCount: manual ? 0 : (finite(research.videoCount) || videos.length),
    averageViews: finite(research.averageViews),
    videos,
    competitors,
  };
  if (manual) nextResearch.manualTopic = true;
  else delete nextResearch.manualTopic;
  return {
    ...source,
    idea: { ...idea, title: String(idea.title ?? '').slice(0, 300) },
    analysis,
    research: nextResearch,
    ...(Number.isFinite(minutes) ? { durationMinutes: Math.min(20, Math.max(1, minutes)) } : {}),
    ...(language ? { language } : {}),
  };
}

function parseScriptRequest(body: unknown) {
  const first = ScriptRequestSchema.safeParse(body);
  if (first.success) return first.data;
  let cleaned = sanitizeScriptRequest(body);
  let second = ScriptRequestSchema.safeParse(cleaned);
  const blockedBySource = !second.success && second.error.issues.some((issue) => issue.path.includes('wikipedia') || issue.path.includes('wikinews'));
  if (blockedBySource) {
    const research = { ...(cleaned as { research: Record<string, unknown> }).research };
    delete research.wikipedia;
    delete research.wikinews;
    cleaned = { ...(cleaned as Record<string, unknown>), research };
    second = ScriptRequestSchema.safeParse(cleaned);
  }
  if (second.success) return second.data;
  logger.warn('Script request rejected', { issues: second.error.issues.slice(0, 4).map((issue) => `${issue.path.join('.')}: ${issue.message}`) });
  throw second.error;
}

export class ScriptController {
  prepareScript: RequestHandler = async (req, res): Promise<void> => {
    try {
      const data = parseScriptRequest(req.body);
      const wpm = isAnimationNiche(data.research.niche) ? 120 : 156;
      const script = typeof req.body.narration === 'string'
        ? scriptService.prepareNarration(data.idea as unknown as ScriptRequest['idea'], req.body.narration, wpm)
        : scriptService.prepareScript(req.body.script, wpm);
      res.json({ success: true, data: { script } });
    } catch (error) {
      res.status(400).json({ success: false, message: 'Ssenariy yoki tadqiqot ma’lumotlari to‘liq emas.' });
    }
  };

  generateScript: RequestHandler = async (
    req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const user = (req as any).user;
      if (!user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required',
        });
        return;
      }

      const validatedData = parseScriptRequest(req.body);
      const userId = Number(user.id ?? user.userId);
      const direction = Number.isInteger(userId) ? loadAudienceDirection(userId) : null;
      if (direction?.tags?.length) {
        const note = `Audience click-through direction: ${direction.tags.slice(0, 8).join(', ')}.`;
        validatedData.analysis.recommendedDirection = [validatedData.analysis.recommendedDirection, note].filter(Boolean).join(' ');
      }

      if (!validatedData.idea) {
        res.status(400).json({
          success: false,
          message: 'Idea is required',
        });
        return;
      }

      if (!validatedData.research) {
        res.status(400).json({
          success: false,
          message: 'Research data is required',
        });
        return;
      }

      if (!validatedData.analysis) {
        res.status(400).json({
          success: false,
          message: 'Analysis data is required',
        });
        return;
      }

      const selected = gatewaySelection(req);
      if (!selected && !hasTextAiKey((req as any).user?.id ?? (req as any).user?.userId)) {
        logger.error('GEMINI_API_KEY is not configured');
        res.status(500).json({
          success: false,
          message: "Bepul AI zaxirasi o'chirilgan. Uni yoqish uchun FREE_TEXT_FALLBACK=false ni olib tashlang, yoki GEMINI_API_KEY (aistudio.google.com/apikey) qo'shing.",
        });
        return;
      }

      const result = await (selected ? new ScriptService(clientForRequest(req, geminiClient)) : scriptService).generateScript({
        idea: validatedData.idea as unknown as ScriptRequest['idea'],
        research: validatedData.research as unknown as ScriptRequest['research'],
        analysis: normalizeAnalysis(validatedData.analysis),
        durationMinutes: validatedData.durationMinutes,
        section: validatedData.section,
        qualityRepair: validatedData.qualityRepair,
        language: validatedData.language,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error generating script:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof Error && error.message === 'WIKIPEDIA_INSUFFICIENT_EVIDENCE') { res.status(422).json({ success: false, message: 'Olingan maqolalarda aynan tanlangan voqea uchun yetarli dalil yo‘q. Umumiy yoki to‘qima ssenariy yaratilmadi.' }); return; }
      if (error instanceof GatewayError) { res.status(error.status).json({ success: false, message: error.message }); return; }
      if (error instanceof AIProviderTimeout) { res.status(504).json({ success: false, code: 'AI_PROVIDER_TIMEOUT', message: error.message }); return; }
      if (error instanceof ZodError) {
        res.status(400).json({ success: false, message: 'G‘oya yoki tadqiqot ma’lumotlari to‘liq emas.' });
        return;
      }
      const message = error instanceof Error ? error.message.toLowerCase() : '';
      const pollinations = message.includes('bepul matn xizmati') || message.includes('bepul matn xizmatiga');
      const invalid = /json|invalid script|failed to generate script/.test(message);
      const code = req.header('x-nurauto-provider') !== 'experiential' && freeTextFallbackEnabled() && (pollinations || invalid) ? 'POLLINATIONS_SCRIPT_FALLBACK' : undefined;
      if (/quota|rate.limit|\b402\b|\b429\b/.test(message)) {
        res.status(429).json({ success: false, code, message: 'AI xizmati band. Birozdan so‘ng qayta urinib ko‘ring.' });
      } else if (invalid) {
        res.status(502).json({ success: false, code, message: 'AI to‘liq ssenariy qaytarmadi. Qayta urinib ko‘ring.' });
      } else if (pollinations || /fetch|network|timeout|timed out|\b503\b/.test(message)) {
        res.status(503).json({ success: false, code, message: 'AI xizmatiga ulanib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.' });
      } else {
        res.status(500).json({ success: false, message: 'Ssenariy yaratilmadi. Qayta urinib ko‘ring.' });
      }
    }
  };

  /**
   * POST /script/wizard
   * Loyiha ustasi uchun to'liq ovoz matni (foydalanuvchining o'z Gemini kaliti bilan).
   */
  generateWizardScript: RequestHandler = async (
    req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const user = (req as any).user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const uid = String(user.id ?? user.userId ?? 'anonymous');
      const data = WizardScriptSchema.parse(req.body);

      const apiKey =
        settingsService.resolveSecret(uid, 'geminiKey') ||
        process.env.GEMINI_API_KEY ||
        process.env.GROQ_API_KEY ||
        '';
      // Kalit bo'lmasa ham davom etamiz: GeminiClient bepul zaxiraga (Pollinations)
      // o'zi tushadi — foydalanuvchi karta/ro'yxatdan o'tishsiz ishlata oladi.
      if (!apiKey) {
        logger.info("Wizard: kalit yo'q — bepul AI zaxirasi ishlatiladi");
      }

      const gemini = clientForRequest(req, new GeminiClient({
        apiKey,
        model: process.env.MODEL || 'gemini-2.5-flash',
      }));

      const result = await generateWizardScript(gemini, {
        topic: data.topic,
        genre: data.genre ?? 'Tarixiy hujjatli film',
        durationMinutes: data.durationMinutes ?? 10,
        language: data.language ?? 'uz',
        styles: data.styles,
        format: data.format,
        channelSummary: data.channelSummary ?? null,
        bestTopics: data.bestTopics,
        mode: data.mode,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      if (error instanceof GatewayError) { res.status(error.status).json({ success: false, message: error.message }); return; }
      if (error instanceof AIProviderTimeout) { res.status(504).json({ success: false, code: 'AI_PROVIDER_TIMEOUT', message: error.message }); return; }
      if (error instanceof ZodError) {
        res.status(400).json({ success: false, message: "Noto'g'ri so'rov" });
        return;
      }
      logger.error('Error generating wizard script:', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : 'Matn yaratilmadi',
      });
    }
  };
}
