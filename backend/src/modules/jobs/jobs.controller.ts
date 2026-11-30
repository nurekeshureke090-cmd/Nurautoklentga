import { type RequestHandler } from 'express';
import { type JobsService, type JobKind } from './jobs.service.js';
import { logger } from '../../utils/logger.js';

/** Job natijasini frontend kutgan formatga keltirish */
function jobToResponse(job: ReturnType<JobsService['getJob']>) {
  if (!job) return null;
  return {
    id: job.id,
    kind: job.kind,
    status: job.status,
    progress: job.progress,
    total: job.total,
    message: job.message,
    // Frontend apiFetch success:true kutadi — natija/sabab hamon ichida
    result: job.result ? JSON.parse(job.result) : null,
    error: job.error,
    createdAt: job.created_at,
    startedAt: job.started_at,
    finishedAt: job.finished_at,
  };
}

export class JobsController {
  constructor(private jobs: JobsService) {}

  /** POST /jobs/:kind/start — ish yaratish, darhol jobId qaytadi */
  start: RequestHandler = async (req, res, _next): Promise<void> => {
    try {
      const user = (req as any).user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const kind = req.params.kind as JobKind;
      if (!['audio', 'image', 'video'].includes(kind)) {
        res.status(400).json({ success: false, message: `Noma'lum ish turi: ${kind}` });
        return;
      }

      const id = this.jobs.createJob(kind, req.body, user.id);
      res.status(202).json({ success: true, data: { id, kind, status: 'pending' } });
    } catch (error) {
      logger.error('Job start error:', error);
      res.status(500).json({ success: false, message: 'Ish yaratilmadi' });
    }
  };

  /** GET /jobs/:id — polling uchun holat */
  status: RequestHandler = async (req, res, _next): Promise<void> => {
    try {
      const user = (req as any).user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ success: false, message: 'ID noto\u2019g\u2019ri' });
        return;
      }

      const job = this.jobs.getJob(id);
      if (!job || job.user_id !== user.id) {
        res.status(404).json({ success: false, message: 'Ish topilmadi' });
        return;
      }

      res.status(200).json({ success: true, data: jobToResponse(job) });
    } catch (error) {
      logger.error('Job status error:', error);
      res.status(500).json({ success: false, message: 'Holat olinmadi' });
    }
  };

  /** GET /jobs — foydalanuvchining oxirgi ishlari */
  list: RequestHandler = async (req, res, _next): Promise<void> => {
    try {
      const user = (req as any).user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const kind = req.query.kind as JobKind | undefined;
      const rows = this.jobs.listJobs(user.id, kind);
      res.status(200).json({ success: true, data: rows.map(jobToResponse) });
    } catch (error) {
      logger.error('Job list error:', error);
      res.status(500).json({ success: false, message: 'Ro\u2019yxat olinmadi' });
    }
  };
}
