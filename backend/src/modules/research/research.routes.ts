import { Router } from 'express';
import { ResearchController } from './research.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const researchController = new ResearchController();

/**
 * @swagger
 * tags:
 *   name: Research
 *   description: Market research endpoints
 */

/**
 * @swagger
 * /research/niches:
 *   get:
 *     summary: Get all available niches
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of niches
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *                       language:
 *                         type: string
 *       401:
 *         description: Unauthorized
 */
router.get('/niches', authenticate, researchController.getNiches);

/**
 * @swagger
 * /research/analyze:
 *   post:
 *     summary: Analyze a niche
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               niche:
 *                 type: string
 *                 enum: [horror, horror_espanol, war_stories, history, vault_verse, entire_history, roblox, alien_dance]
 *                 description: Niche ID to analyze
 *     responses:
 *       200:
 *         description: Research results
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Invalid niche
 */
router.post('/analyze', authenticate, researchController.analyzeNiche);

export default router;