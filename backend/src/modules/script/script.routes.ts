import { Router } from 'express';
import { ScriptController } from './script.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const scriptController = new ScriptController();

/**
 * @swagger
 * tags:
 *   name: Script
 *   description: Script generation endpoints
 */

/**
 * @swagger
 * /script/generate:
 *   post:
 *     summary: Generate YouTube video script
 *     tags: [Script]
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
 *         description: Video script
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
 *                     script:
 *                       type: object
 *                       properties:
 *                         title:
 *                           type: string
 *                         hook:
 *                           type: string
 *                         structure:
 *                           type: array
 *                         metadata:
 *                           type: object
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Invalid request
 */
router.post('/generate', authenticate, scriptController.generateScript);
router.post('/prepare', authenticate, scriptController.prepareScript);
router.post('/wizard', authenticate, scriptController.generateWizardScript);

export default router;