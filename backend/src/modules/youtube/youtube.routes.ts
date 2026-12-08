import { Router } from 'express';
import { YouTubeController } from './youtube.controller.js';
import { authenticate } from '../auth/auth.middleware.js';
import { youtubeCookieContext } from './youtube.cookie-store.js';

const router = Router();
// Baza yo'q bo'lsa (Vercel) — ulangan kanal shifrlangan cookie'da saqlanadi
router.use(youtubeCookieContext);
const youtubeController = new YouTubeController();

/**
 * @swagger
 * tags:
 *   name: YouTube
 *   description: YouTube integration endpoints
 */

/**
 * @swagger
 * /youtube/connect:
 *   get:
 *     summary: Start YouTube OAuth flow
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: YouTube auth URL
 *       401:
 *         description: Unauthorized
 */
router.get('/connect', authenticate, youtubeController.connect);

/**
 * @swagger
 * /youtube/analyze-channel:
 *   post:
 *     summary: AI tahlil — kanal yo'nalishi va tavsiyalar
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Kanal tahlili
 *       400:
 *         description: Kanal ulanmagan
 */
router.post('/analyze-channel', authenticate, youtubeController.analyzeChannel);

/**
 * @swagger
 * /youtube/insights:
 *   post:
 *     summary: vidIQ uslubidagi kanal tahlili (kanal ID / @handle / havola)
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Kanal insightlari
 */
router.post('/insights', authenticate, youtubeController.channelInsights);

/**
 * @swagger
 * /youtube/transcript/{videoId}:
 *   get:
 *     summary: Video to'liq matni (subtitr)
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Transkript
 */
router.get('/transcript/:videoId', authenticate, youtubeController.videoTranscript);

/**
 * @swagger
 * /youtube/analyze-transcript:
 *   post:
 *     summary: Transkriptni AI bilan tahlil qilish (hook, struktura, keyingi g'oya)
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 */
router.post('/analyze-transcript', authenticate, youtubeController.analyzeTranscriptHandler);

/**
 * @swagger
 * /youtube/retention:
 *   post:
 *     summary: Video retention tahlili — tomoshabinlar qayerda chiqib ketadi va nega
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Retention egri chizig'i, tushish nuqtalari va AI xulosasi
 *       400:
 *         description: Video topilmadi yoki ma'lumot yetarli emas
 */
router.post('/retention', authenticate, youtubeController.videoRetention);
router.post('/retention-explain', authenticate, youtubeController.explainRetention);

/**
 * @swagger
 * /youtube/thumbnail:
 *   post:
 *     summary: Yuklangan videoga oblojka qo'yish
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 */
router.post('/thumbnail', authenticate, youtubeController.setVideoThumbnail);

/**
 * @swagger
 * /youtube/radar:
 *   post:
 *     summary: Qizib turgan nishalarni topish (raqobat kam, tezlik yuqori)
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 */
router.post('/radar', authenticate, youtubeController.nicheRadar);

/**
 * @swagger
 * /youtube/callback:
 *   get:
 *     summary: YouTube OAuth callback
 *     tags: [YouTube]
 *     parameters:
 *       - in: query
 *         name: code
 *         schema:
 *           type: string
 *         description: Authorization code from YouTube
 *     responses:
 *       302:
 *         description: Redirect to frontend
 *       400:
 *         description: Invalid code
 */
router.get('/callback', youtubeController.callback);

/**
 * @swagger
 * /youtube/channel:
 *   get:
 *     summary: Get connected YouTube channel info
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Channel data
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: No YouTube account connected
 */
router.get('/channel', authenticate, youtubeController.getChannel);

/**
 * @swagger
 * /youtube/stats:
 *   get:
 *     summary: Get channel statistics
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Channel statistics
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: No YouTube account connected
 */
router.get('/stats', authenticate, youtubeController.getStats);

/**
 * @swagger
 * /youtube/videos:
 *   get:
 *     summary: Get videos from channel
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: maxResults
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Maximum number of videos to return
 *     responses:
 *       200:
 *         description: List of videos
 *       401:
 *         description: Unauthorized
 */
router.get('/videos', authenticate, youtubeController.getVideos);

/**
 * @swagger
 * /youtube/upload/session:
 *   post:
 *     summary: Start a resumable upload session (returns a Google session URL; the video itself is PUT directly to Google from the browser)
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, fileSize, contentType]
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               privacyStatus:
 *                 type: string
 *                 enum: [public, unlisted, private]
 *               tags:
 *                 type: array
 *                 items:
 *                   type: string
 *               fileSize:
 *                 type: integer
 *               contentType:
 *                 type: string
 *     responses:
 *       201:
 *         description: Resumable session URL returned
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Invalid request
 */
router.post('/upload/session', authenticate, youtubeController.startUploadSession);

/**
 * @swagger
 * /youtube/upload/session-status:
 *   post:
 *     summary: Check/finalize a resumable upload session after all chunks are PUT to Google
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [sessionUrl]
 *             properties:
 *               sessionUrl:
 *                 type: string
 *     responses:
 *       200:
 *         description: Session status (pending or completed with video data)
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Invalid session URL
 */
router.post('/upload/session-status', authenticate, youtubeController.checkUploadSession);

/**
 * @swagger
 * /youtube/analytics:
 *   post:
 *     summary: Get YouTube analytics
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               startDate:
 *                 type: string
 *                 format: date
 *               endDate:
 *                 type: string
 *                 format: date
 *               metrics:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Analytics data
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: No YouTube account connected
 */
router.post('/analytics', authenticate, youtubeController.getAnalytics);

/**
 * @swagger
 * /youtube/disconnect:
 *   post:
 *     summary: Disconnect YouTube account
 *     tags: [YouTube]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Disconnected successfully
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: No YouTube account connected
 */
router.post('/disconnect', authenticate, youtubeController.disconnect);

export default router;