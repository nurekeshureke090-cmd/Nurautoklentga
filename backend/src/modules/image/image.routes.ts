import { Router } from 'express';
import { ImageController } from './image.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const imageController = new ImageController();

/**
 * @swagger
 * tags:
 *   name: Image
 *   description: Image generation endpoints
 */

/**
 * @swagger
 * /image/generate:
 *   post:
 *     summary: Generate images from script (server-side, legacy)
 *     tags: [Image]
 *     security:
 *       - bearerAuth: []
 */
router.post('/generate', authenticate, imageController.generateImages);

/**
 * @swagger
 * /image/prompts:
 *   post:
 *     summary: Generate shot prompts without generating images
 *     tags: [Image]
 *     security:
 *       - bearerAuth: []
 */
router.post('/prompts', authenticate, imageController.generatePrompts);

/**
 * @swagger
 * /image/upload:
 *   post:
 *     summary: Upload client-generated images (base64)
 *     tags: [Image]
 *     security:
 *       - bearerAuth: []
 */
router.post('/upload', authenticate, imageController.uploadImages);

/**
 * @swagger
 * /image/upload-video:
 *   post:
 *     summary: Upload Veo-generated video clips (base64)
 *     tags: [Image]
 *     security:
 *       - bearerAuth: []
 */
router.post('/upload-video', authenticate, imageController.uploadVideos);

export default router;
