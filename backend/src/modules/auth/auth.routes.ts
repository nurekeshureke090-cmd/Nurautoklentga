import { Router, type RequestHandler } from 'express';
import passport from 'passport';
import { AuthController } from './auth.controller.js';
import { authenticate } from './auth.middleware.js';
import { googleConfigured } from './passport.js';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../../config/index.js';

const router = Router();
const authController = new AuthController();

/** Google sozlanmagan bo'lsa aniq xabar beramiz, passport xatosi emas */
const requireGoogle: RequestHandler = (_req, res, next) => {
  if (!googleConfigured) {
    res.status(503).json({
      success: false,
      message: 'Google orqali kirish sozlanmagan',
    });
    return;
  }
  next();
};

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Authentication endpoints
 */

/**
 * @swagger
 * /auth/google:
 *   get:
 *     summary: Initiate Google OAuth login
 *     tags: [Auth]
 *     responses:
 *       302:
 *         description: Redirect to Google login
 */
router.get(
  '/google',
  requireGoogle,
  (req, res, next) => {
    const state = randomBytes(32).toString('hex');
    res.cookie('googleLoginState', state, {httpOnly:true,secure:!config.isDevelopment,sameSite:'lax',maxAge:10*60*1000,path:'/auth'});
    passport.authenticate('google', {scope:['profile','email'],session:false,state})(req,res,next);
  }
);

/**
 * @swagger
 * /auth/google/callback:
 *   get:
 *     summary: Google OAuth callback
 *     tags: [Auth]
 *     parameters:
 *       - in: query
 *         name: code
 *         schema:
 *           type: string
 *         description: Authorization code from Google
 *     responses:
 *       302:
 *         description: Redirect to frontend with token
 *       400:
 *         description: Authentication failed
 */
router.get(
  '/google/callback',
  requireGoogle,
  (req, res, next) => {
    const saved = req.cookies?.googleLoginState;
    const state = req.query.state;
    res.clearCookie('googleLoginState', {httpOnly:true,secure:!config.isDevelopment,sameSite:'lax',path:'/auth'});
    if (typeof saved !== 'string' || typeof state !== 'string' || !/^[a-f0-9]{64}$/.test(saved) || !/^[a-f0-9]{64}$/.test(state) || !timingSafeEqual(Buffer.from(saved),Buffer.from(state))) {
      res.redirect(`${config.frontendUrl}/login?error=authentication_failed`); return;
    }
    next();
  },
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${config.frontendUrl}/login?error=authentication_failed`,
  }),
  authController.googleCallback
);

/**
 * @swagger
 * /auth/me:
 *   get:
 *     summary: Get current authenticated user
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User data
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
 *                     id:
 *                       type: number
 *                     email:
 *                       type: string
 *                     name:
 *                       type: string
 *                     avatar:
 *                       type: string
 *                     googleId:
 *                       type: string
 *       401:
 *         description: Unauthorized
 */
/**
 * @swagger
 * /auth/dev-login:
 *   get:
 *     summary: Google'siz test kirishi (faqat DEV_LOGIN_KEY o'rnatilgan bo'lsa)
 *     tags: [Auth]
 *     parameters:
 *       - in: query
 *         name: key
 *         schema:
 *           type: string
 *     responses:
 *       302:
 *         description: Frontend'ga token bilan yo'naltiriladi
 *       404:
 *         description: Kalit noto'g'ri yoki dev-login o'chirilgan
 */
router.get('/dev-login', authController.devLogin);

/**
 * @swagger
 * /auth/guest:
 *   post:
 *     summary: Login'siz mehmon sessiyasi (faqat GUEST_MODE=true bo'lsa)
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: accessToken qaytariladi
 *       404:
 *         description: Mehmon rejimi o'chirilgan
 */
router.post('/guest', authController.guestLogin);

router.get('/me', authenticate, authController.getMe);

/**
 * @swagger
 * /auth/refresh:
 *   post:
 *     summary: Refresh access token
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: New access token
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
 *                     accessToken:
 *                       type: string
 *       401:
 *         description: Invalid refresh token
 */
router.post('/refresh', authController.refreshToken);

/**
 * @swagger
 * /auth/logout:
 *   post:
 *     summary: Logout user
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Logged out successfully
 *       401:
 *         description: Unauthorized
 */
router.post('/logout', authenticate, authController.logout);

export default router;