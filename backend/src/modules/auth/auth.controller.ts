import { type Request, type Response, type NextFunction } from 'express';
import { AuthService } from './auth.service.js';
import { logger } from '../../utils/logger.js';
import { config } from '../../config/index.js';

export class AuthController {
  private authService: AuthService;

  constructor() {
    this.authService = new AuthService();
  }

  googleAuth = (_req: Request, res: Response): void => {
    res.status(200).json({
      message: 'Google authentication endpoint - redirect to /auth/google',
    });
  };

  googleCallback = (req: Request, res: Response): void => {
    const user = (req as any).user;
    
    if (!user) {
      const errorMessage = (req.query as any).error || 'authentication_failed';
      res.redirect(`${config.frontendUrl}/login?error=${errorMessage}`);
      return;
    }

    this.authService.createSession(user.id)
      .then(({ accessToken, refreshToken }) => {
        // Cookie 1 yil saqlanadi — brauzer 100 marta yopilsa ham login so'ralmaydi
        const rememberDays = 365;
        res.cookie('refreshToken', refreshToken, {
          httpOnly: true,
          secure: !config.isDevelopment,
          sameSite: 'lax',
          maxAge: rememberDays * 24 * 60 * 60 * 1000,
          path: '/auth/refresh',
        });

        // Frontend mavjud — token bilan to'g'ridan-to'g'ri yo'naltiramiz
        const redirectUrl = `${config.frontendUrl}/auth/callback?token=${accessToken}`;
        res.redirect(redirectUrl);
      })
      .catch((error) => {
        logger.error('Google callback error:', error);
        res.redirect(`${config.frontendUrl}/login?error=authentication_failed`);
      });
  };

  getMe = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const user = (req as any).user;
      
      if (!user) {
        res.status(401).json({
          success: false,
          message: 'Not authenticated',
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          id: user.id,
          email: user.email,
          name: user.name,
          avatar: user.avatar,
          googleId: user.googleId,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  refreshToken = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const refreshToken = req.cookies.refreshToken;

      if (!refreshToken) {
        res.status(401).json({
          success: false,
          message: 'Refresh token not found',
        });
        return;
      }

      this.authService.refreshAccessToken(refreshToken)
        .then((tokens) => {
          if (!tokens) {
            res.clearCookie('refreshToken', {
              path: '/auth/refresh',
            });
            res.status(401).json({
              success: false,
              message: 'Invalid or expired refresh token',
            });
            return;
          }

          res.cookie('refreshToken', tokens.refreshToken, {
            httpOnly: true,
            secure: !config.isDevelopment,
            sameSite: 'lax',
            maxAge: 365 * 24 * 60 * 60 * 1000,
            path: '/auth/refresh',
          });

          res.status(200).json({
            success: true,
            data: {
              accessToken: tokens.accessToken,
            },
          });
        })
        .catch((error) => {
          next(error);
        });
    } catch (error) {
      next(error);
    }
  };

  logout = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const refreshToken = req.cookies.refreshToken;

      if (refreshToken) {
        this.authService.deleteSession(refreshToken)
          .then(() => {
            res.clearCookie('refreshToken', {
              path: '/auth/refresh',
            });
            res.status(200).json({
              success: true,
              message: 'Logged out successfully',
            });
          })
          .catch((error) => {
            next(error);
          });
      } else {
        res.clearCookie('refreshToken', {
          path: '/auth/refresh',
        });
        res.status(200).json({
          success: true,
          message: 'Logged out successfully',
        });
      }
    } catch (error) {
      next(error);
    }
  };
}