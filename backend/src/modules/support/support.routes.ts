import { Router } from 'express';
import { SupportController } from './support.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

const router = Router();
const supportController = new SupportController();

/**
 * @swagger
 * /support/contact:
 *   post:
 *     summary: Send a support / contact message (public)
 *     tags: [Support]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               email:
 *                 type: string
 *               category:
 *                 type: string
 *                 enum: [general, bug, login, youtube, feature]
 *               subject:
 *                 type: string
 *               message:
 *                 type: string
 *     responses:
 *       200:
 *         description: Message stored
 */
router.post('/contact', supportController.sendMessage);

/**
 * @swagger
 * /support/client-error:
 *   post:
 *     summary: Log a client-side error (public, rate-limited)
 *     tags: [Support]
 */
router.post('/client-error', supportController.logClientError);

/**
 * @swagger
 * /support/messages:
 *   get:
 *     summary: List support messages (admin)
 *     tags: [Support]
 */
router.get('/messages', authenticate, supportController.listMessages);

/**
 * @swagger
 * /support/messages/{id}/status:
 *   patch:
 *     summary: Update message status (admin)
 *     tags: [Support]
 */
router.patch('/messages/:id/status', authenticate, supportController.updateStatus);

export default router;
