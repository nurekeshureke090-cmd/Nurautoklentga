import { type Request, type Response, type NextFunction } from "express";
import crypto from "crypto";

export const csrfProtection = (req: Request, res: Response, next: NextFunction): void => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (!req.cookies['csrf_token']) {
      const token = crypto.randomBytes(32).toString('hex');
      res.cookie('csrf_token', token, {
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
      });
    }
    return next();
  }

  const tokenFromHeader = req.header('X-CSRF-Token');
  const tokenFromCookie = req.cookies['csrf_token'];

  if (!tokenFromCookie || !tokenFromHeader || tokenFromHeader !== tokenFromCookie) {
    res.status(403).json({ success: false, message: 'Invalid or missing CSRF token' });
    return;
  }

  next();
};
