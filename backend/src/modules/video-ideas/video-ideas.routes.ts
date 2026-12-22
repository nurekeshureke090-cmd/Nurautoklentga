import { Router } from 'express';
import { VideoIdeaController } from './video-ideas.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const videoIdeaController = new VideoIdeaController();

/**
 * @swagger
 * tags:
 *   name: Video Ideas
 *   description: Video idea generation endpoints
 */

/**
 * @swagger
 * /video-ideas/generate:
 *   post:
 *     summary: Generate YouTube video ideas
 *     tags: [Video Ideas]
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
 *               analysis:
 *                 type: object
 *                 description: AI analysis from /ai/analyze
 *     responses:
 *       200:
 *         description: Video ideas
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
 *                     ideas:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: number
 *                           title:
 *                             type: string
 *                           hook:
 *                             type: string
 *                           viralScore:
 *                             type: number
 *                           estimatedCTR:
 *                             type: string
 *                     topIdeas:
 *                       type: array
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Invalid request
 */
router.post('/competitor', authenticate, videoIdeaController.competitorIdea);
router.post('/generate', authenticate, videoIdeaController.generateIdeas);
router.post('/score', authenticate, videoIdeaController.scoreIdeas);

export default router;