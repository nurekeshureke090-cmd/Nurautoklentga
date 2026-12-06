import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { verifyAccessToken } from './jwt.js';
import { AuthService } from './auth.service.js';
import { logger } from '../../utils/logger.js';
import { getDatabaseSafe } from '../../database/resilient.js';
import { isGuestModeEnabled } from './guest-mode.js';
import { mongoAuthEnabled } from './mongo-auth.js';

const authService = new AuthService();

export interface AuthenticatedRequest extends Request {
  user?: {
    id: number;
    email: string;
    googleId: string;
    name: string;
    avatar: string | null;
  };
}

export const authenticate: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      message: 'No token provided',
    });
    return;
  }

  const token = authHeader.split(' ')[1];
  const payload = verifyAccessToken(token);

  if (!payload || (payload.googleId === 'guest-user' && !isGuestModeEnabled())) {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired token',
    });
    return;
  }

  // Bazasiz (serverless) rejim: foydalanuvchi jadvali yo'q — JWT payload'dan foydalanamiz.
  const dbAvailable = Boolean(getDatabaseSafe());
  if ((!dbAvailable && !mongoAuthEnabled()) || (mongoAuthEnabled() && payload.googleId === 'guest-user')) {
    (req as AuthenticatedRequest).user = {
      id: payload.userId,
      email: payload.email,
      googleId: payload.googleId ?? '',
      name: (payload.email ?? '').split('@')[0] ?? 'Mehmon',
      avatar: null,
    };
    next();
    return;
  }

  // Get user from database
  authService.findUserById(payload.userId)
    .then((user) => {
      if (!user || user.google_id !== payload.googleId) {
        res.status(401).json({
          success: false,
          message: 'User not found',
        });
        return;
      }

      // Attach user to request
      (req as AuthenticatedRequest).user = {
        id: user.id,
        email: user.email,
        googleId: user.google_id,
        name: user.name,
        avatar: user.avatar,
      };

      next();
    })
    .catch((error) => {
      logger.error('Authentication middleware error:', error);
      res.status(500).json({
        success: false,
        message: 'Authentication error',
      });
    });
};

export const optionalAuthenticate: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    const payload = verifyAccessToken(token);

    if (payload) {
      // Attach user if token is valid
      authService.findUserById(payload.userId).then((user) => {
        if (user) {
          (req as AuthenticatedRequest).user = {
            id: user.id,
            email: user.email,
            googleId: user.google_id,
            name: user.name,
            avatar: user.avatar,
          };
        }
        next();
      }).catch(() => {
        next();
      });
    } else {
      next();
    }
  } else {
    next();
  }
};