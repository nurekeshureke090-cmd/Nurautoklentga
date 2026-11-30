import { Router } from 'express';
import { ThumbnailController } from './thumbnail.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const thumbnailController = new ThumbnailController();

/**
 * @swagger
 * tags:
 *   name: Thumbnail
 *   description: Thumbnail generation endpoints
 */

/**
 * @swagger
 * /thumbnail/generate:
 *   post:
 *     summary: Generate YouTube thumbnail concept
 *     tags: [Thumbnail]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               idea:
 *                 type: object
 *                 description: Video idea from /video-ideas/generate
 *               research:
 *                 type: object
 *                 description: Research data from /research/analyze
 *               analysis:
 *                 type: object
 *                 description: AI analysis from /ai/analyze
 *     responses:
 *       200:
 *         description: Thumbnail concept
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     thumbnail:
 *                       type: object
 *                       properties:
 *                         concept:
 *                           type: string
 *                         prompt:
 *                           type: string
 *                         colors:
 *                           type: object
 *                         textOverlay:
 *                           type: object
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Invalid request
 */
router.post('/generate', authenticate, thumbnailController.generateThumbnail);

export default router;