import { Router } from 'express';
import { authenticate } from '../auth/auth.middleware.js';
import { settingsService, type SecretField } from './settings.service.js';
import { logger } from '../../utils/logger.js';

const router = Router();

function userId(req: { user?: { id?: number; userId?: number } }): string {
  const u = req.user;
  return String(u?.id ?? u?.userId ?? 'anonymous');
}

/**
 * @swagger
 * tags:
 *   name: Settings
 *   description: Foydalanuvchi sozlamalari va API kalitlar
 */

/**
 * @swagger
 * /settings:
 *   get:
 *     summary: Sozlamalarni olish (kalitlar maskalangan)
 *     tags: [Settings]
 *     security:
 *       - bearerAuth: []
 */
router.get('/', authenticate, (req, res) => {
  try {
    res.status(200).json({ success: true, data: settingsService.publicSettings(userId(req as never)) });
  } catch (err) {
    logger.error('GET /settings failed', err);
    res.status(500).json({ success: false, message: 'Sozlamalarni olishda xatolik' });
  }
});

/**
 * @swagger
 * /settings:
 *   put:
 *     summary: Sozlamalarni yangilash (avto-saqlash)
 *     tags: [Settings]
 *     security:
 *       - bearerAuth: []
 */
router.put('/', authenticate, (req, res) => {
  try {
    const body = req.body as {
      language?: 'uz' | 'ru' | 'en';
      theme?: 'dark' | 'light' | 'system';
      workingFolder?: string;
      licenseKey?: string;
      secrets?: Partial<Record<SecretField, string>>;
    };

    // Kalitlarni tozalash (uzunlik chegarasi)
    if (body.secrets) {
      for (const [k, v] of Object.entries(body.secrets)) {
        if (typeof v !== 'string') delete body.secrets[k as SecretField];
        else if (v.length > 512) {
          res.status(400).json({ success: false, message: 'Kalit juda uzun' });
          return;
        }
      }
    }

    const data = settingsService.update(userId(req as never), body);
    res.status(200).json({ success: true, data });
  } catch (err) {
    logger.error('PUT /settings failed', err);
    res.status(500).json({ success: false, message: 'Sozlamalarni saqlashda xatolik' });
  }
});

/**
 * @swagger
 * /settings/test/youtube:
 *   post:
 *     summary: YouTube API kalitini tekshirish
 *     tags: [Settings]
 *     security:
 *       - bearerAuth: []
 */
router.post('/test/youtube', authenticate, async (req, res) => {
  const key = settingsService.resolveSecret(userId(req as never), 'youtubeApiKey');
  if (!key) {
    res.status(400).json({ success: false, message: 'YouTube API kaliti kiritilmagan' });
    return;
  }
  try {
    const r = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet&chart=mostPopular&maxResults=1&key=${encodeURIComponent(key)}`,
    );
    if (!r.ok) {
      const body = await r.text();
      res.status(400).json({
        success: false,
        message:
          r.status === 403
            ? 'Kalit rad etildi (403) — YouTube Data API v3 yoqilganini va kvotani tekshiring'
            : `YouTube API xato: ${r.status} ${body.slice(0, 120)}`,
      });
      return;
    }
    res.status(200).json({ success: true, data: { ok: true, message: 'Kalit ishlayapti' } });
  } catch (err) {
    logger.error('YouTube key test failed', err);
    res.status(500).json({ success: false, message: 'Tekshirishda xatolik' });
  }
});

export default router;
