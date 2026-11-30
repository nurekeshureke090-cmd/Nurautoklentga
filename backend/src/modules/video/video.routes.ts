import { Router } from 'express';
import { VideoController } from './video.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const videoController = new VideoController();

/**
 * @swagger
 * tags:
 *   name: Video
 *   description: Video generation (FFmpeg)
 */

/**
 * @swagger
 * /video/generate:
 *   post:
 *     summary: Generate video from audio + images
 *     tags: [Video]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - parts
 *             properties:
 *               title:
 *                 type: string
 *               parts:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     part:
 *                       type: number
 *                     audioUrl:
 *                       type: string
 *                     imageUrl:
 *                       type: string
 *               resolution:
 *                 type: string
 *                 enum: [1920x1080, 1280x720, 1080x1920]
 *               fps:
 *                 type: number
 *     responses:
 *       200:
 *         description: Video generated
 *       401:
 *         description: Unauthorized
 */
router.post('/generate', authenticate, videoController.generateVideo);

/**
 * @swagger
 * /video/list:
 *   get:
 *     summary: List generated videos
 *     tags: [Video]
 *     responses:
 *       200:
 *         description: List of videos
 */
router.get('/list', videoController.listVideos);

export default router;
