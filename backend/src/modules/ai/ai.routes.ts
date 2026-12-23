import { Router } from 'express';
import { AIController } from './ai.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const aiController = new AIController();

/**
 * @swagger
 * tags:
 *   name: AI
 *   description: AI analysis endpoints
 */

/**
 * @swagger
 * /ai/analyze:
 *   post:
 *     summary: Analyze research data using AI
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               research:
 *                 type: object
 *                 description: Research data from /research/analyze
 *     responses:
 *       200:
 *         description: AI analysis results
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
 *                     analysis:
 *                       type: object
 *                       properties:
 *                         marketSummary:
 *                           type: string
 *                         successfulPatterns:
 *                           type: array
 *                           items:
 *                             type: string
 *                         avoidPatterns:
 *                           type: array
 *                           items:
 *                             type: string
 *                         contentGaps:
 *                           type: array
 *                           items:
 *                             type: string
 *                         recommendedDirection:
 *                           type: string
 *                         audienceProfile:
 *                           type: string
 *                         confidence:
 *                           type: number
 *                     metrics:
 *                       type: object
 *                       properties:
 *                         responseTime:
 *                           type: number
 *                         totalTokens:
 *                           type: number
 *                         model:
 *                           type: string
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Invalid request
 */
router.post('/analyze', authenticate, aiController.analyzeResearch);
router.post('/horror-text', authenticate, aiController.horrorText);
router.get('/experiential/models', authenticate, aiController.listModels);
router.post('/experiential/upload-metadata', authenticate, aiController.uploadMetadata);

export default router;