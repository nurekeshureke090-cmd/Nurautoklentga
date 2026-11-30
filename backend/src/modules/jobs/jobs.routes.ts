import { Router } from 'express';
import { JobsController } from './jobs.controller.js';
import { authenticate } from '../auth/auth.middleware.js';
import { type JobsService } from './jobs.service.js';

export function createJobsRouter(jobs: JobsService): Router {
  const router = Router();
  const controller = new JobsController(jobs);

  /**
   * POST /jobs/:kind/start — uzun generatsiyani fonda boshlash.
   * kind: audio | image | video
   * Body: modul kutygan to'liq payload (masalan audio uchun {script, voice, language})
   * Javob: 202 { id, kind, status }
   */
  router.post('/:kind/start', authenticate, controller.start);

  /** GET /jobs/:id — holat/progress polling */
  router.get('/:id', authenticate, controller.status);

  /** GET /jobs — oxirgi ishlar ro'yxati */
  router.get('/', authenticate, controller.list);

  return router;
}
