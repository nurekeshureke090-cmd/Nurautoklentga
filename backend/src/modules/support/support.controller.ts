import { type Request, type Response, type NextFunction } from 'express';
import { SupportService } from './support.service.js';
import { logger } from '../../utils/logger.js';
import { AppError } from '../../middlewares/errorHandler.js';

const supportService = new SupportService();

const CATEGORIES = ['general', 'bug', 'login', 'youtube', 'feature'] as const;
type Category = (typeof CATEGORIES)[number];

function asCategory(v: unknown): Category {
  return CATEGORIES.includes(v as Category) ? (v as Category) : 'general';
}

function clean(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export class SupportController {
  sendMessage = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const message = clean(req.body?.message, 4000);
      if (!message) {
        throw new AppError('Xabar matni bo\'sh bo\'lishi mumkin emas', 400);
      }

      const email = clean(req.body?.email, 200);
      const user = (req as any).user;

      const category = asCategory(req.body?.category);
      const saved = supportService.saveMessage({
        userId: user?.id ?? null,
        email: email || user?.email || null,
        category,
        subject: clean(req.body?.subject, 200) || null,
        message,
        ip: req.ip ?? null,
        userAgent: clean(req.headers['user-agent'], 300) || null,
      });

      logger.info('Support message received', { id: saved.id, category });

      res.status(200).json({
        success: true,
        data: { id: saved.id },
        message: 'Xabaringiz qabul qilindi. Tez orada aloqaga chiqamiz!',
      });
    } catch (error) {
      next(error);
    }
  };

  logClientError = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const msg = clean(req.body?.message, 2000) || 'Unknown client error';
      supportService.logError('CLIENT', msg, {
        stack: clean(req.body?.stack, 4000) || undefined,
        url: clean(req.body?.url, 500) || undefined,
        userAgent: clean(req.headers['user-agent'], 300) || undefined,
        level: clean(req.body?.level, 10) || 'error',
      });

      res.status(200).json({ success: true });
    } catch (error) {
      next(error);
    }
  };

  listMessages = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const messages = supportService.listMessages();
      res.status(200).json({ success: true, data: messages });
    } catch (error) {
      next(error);
    }
  };

  updateStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const status = clean(req.body?.status, 20);
      if (!Number.isInteger(id) || !['new', 'read', 'done'].includes(status)) {
        throw new AppError('Noto\'g\'ri so\'rov', 400);
      }
      supportService.setStatus(id, status);
      res.status(200).json({ success: true });
    } catch (error) {
      next(error);
    }
  };
}
