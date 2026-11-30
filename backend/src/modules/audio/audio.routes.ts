import { Router } from 'express';
import { AudioController } from './audio.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const audioController = new AudioController();

/**
 * @swagger
 * tags:
 *   name: Audio
 *   description: Text-to-speech audio generation (Edge TTS)
 */

/**
 * @swagger
 * /audio/languages:
 *   get:
 *     summary: Get supported languages and voices
 *     tags: [Audio]
 *     responses:
 *       200:
 *         description: Languages with voices
 */
router.get('/languages', audioController.getLanguages);

/**
 * @swagger
 * /audio/voices:
 *   get:
 *     summary: List all Edge TTS voices
 *     tags: [Audio]
 *     parameters:
 *       - in: query
 *         name: language
 *         schema:
 *           type: string
 *           enum: [en, ru, es]
 *       - in: query
 *         name: gender
 *         schema:
 *           type: string
 *           enum: [Male, Female]
 *     responses:
 *       200:
 *         description: List of voices
 */
router.get('/voices', audioController.listVoices);

/**
 * @swagger
 * /audio/demo:
 *   post:
 *     summary: Generate demo audio for a voice
 *     tags: [Audio]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - voice
 *             properties:
 *               voice:
 *                 type: string
 *                 example: en-US-EmmaMultilingualNeural
 *               language:
 *                 type: string
 *                 enum: [en, ru, es]
 *                 default: en
 *               text:
 *                 type: string
 *                 maxLength: 10000
 *     responses:
 *       200:
 *         description: Demo audio generated
 */
router.post('/demo', audioController.generateDemo);

/**
 * @swagger
 * /audio/generate:
 *   post:
 *     summary: Generate voiceover from script
 *     tags: [Audio]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - script
 *             properties:
 *               script:
 *                 type: object
 *               voice:
 *                 type: string
 *                 example: en-US-EmmaMultilingualNeural
 *               language:
 *                 type: string
 *                 enum: [en, ru, es]
 *                 default: en
 *               rate:
 *                 type: string
 *                 example: "+0%"
 *               volume:
 *                 type: string
 *                 example: "+0%"
 *               pitch:
 *                 type: string
 *                 example: "+0Hz"
 *     responses:
 *       200:
 *         description: Voiceover generated
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Invalid request
 */
router.post('/generate', authenticate, audioController.generateVoiceover);

export default router;
