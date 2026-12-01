import type Database from 'better-sqlite3';
import { logger } from '../../utils/logger.js';

/**
 * Fon navbati — uzun generatsiyalar uchun.
 *
 * Muammo: Cloudflare origin'ga 100 sekund javob muddati beradi (524 xatosi).
 * Audio/video/rasm generatsiyasi ko'pincha undan uzoq davom etadi.
 *
 * Yechim: POST darhol jobId qaytaradi, ish fonda davom etadi, frontend
 * GET /jobs/:id ni polling qiladi (har so'rov < 100s → 524 imkonsiz).
 */

export type JobKind = 'audio' | 'image' | 'video';
export type JobStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface JobRow {
  id: number;
  kind: JobKind;
  status: JobStatus;
  progress: number;
  total: number;
  message: string | null;
  payload: string;
  result: string | null;
  error: string | null;
  user_id: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

/** Ishning o'zi — kind bo'yicha controller tomonidan beriladi */
export type JobRunner = (
  payload: unknown,
  onProgress: (done: number, total: number, message?: string) => void
) => Promise<unknown>;

export class JobsService {
  private db: Database.Database;
  /** Navbatdagi/pending ishlar (id bo'yicha tartib) */
  private queue: Array<{ id: number; kind: JobKind; payload: unknown; userId: number }> = [];
  private running = false;
  private runners = new Map<JobKind, JobRunner>();

  constructor(db: Database.Database) {
    this.db = db;
    // Server qayta ishga tushganda yarim qolgan "running" ishlarni failed deb belgilaymiz
    // (内存da yo'qolgan, davom etish imkonsiz) — foydalanuvchi qayta boshlay oladi.
    const stale = this.db
      .prepare(
        "UPDATE jobs SET status = 'failed', error = 'Server qayta ishga tushdi — ish uzildi, qayta boshlang.', finished_at = CURRENT_TIMESTAMP WHERE status IN ('running','pending')"
      )
      .run();
    if (stale.changes > 0) {
      logger.warn(`Marked ${stale.changes} stale job(s) as failed after restart`);
    }
  }

  /** Har bir kind uchun ishga tushiruvchi funksiyani ro'yxatdan o'tkazish */
  registerRunner(kind: JobKind, runner: JobRunner): void {
    this.runners.set(kind, runner);
  }

  /** Yangi ish yaratish va navbatga qo'yish */
  createJob(kind: JobKind, payload: unknown, userId: number): number {
    const info = this.db
      .prepare('INSERT INTO jobs (kind, payload, user_id) VALUES (?, ?, ?)')
      .run(kind, JSON.stringify(payload), userId);

    const id = (info.lastInsertRowid as number);
    this.queue.push({ id, kind, payload, userId });
    logger.info(`Job #${id} (${kind}) created by user ${userId}`);

    // Navbat bo'sh bo'lsa darhol ishga tushiramiz (await qilmaymiz — fonda)
    void this.drain();
    return id;
  }

  /** Navbatni haydash — bir vaqtda BITTA ish (1 yadroli VPS) */
  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;

    try {
      while (this.queue.length > 0) {
        const job = this.queue.shift()!;
        await this.runJob(job);
      }
    } finally {
      this.running = false;
    }
  }

  private async runJob(job: { id: number; kind: JobKind; payload: unknown; userId: number }): Promise<void> {
    const runner = this.runners.get(job.kind);
    if (!runner) {
      this.finish(job.id, 'failed', undefined, `Runner topilmadi: ${job.kind}`);
      return;
    }

    this.db
      .prepare("UPDATE jobs SET status = 'running', started_at = CURRENT_TIMESTAMP, progress = 0 WHERE id = ?")
      .run(job.id);

    const onProgress = (done: number, total: number, message?: string) => {
      this.db
        .prepare('UPDATE jobs SET progress = ?, total = ?, message = ? WHERE id = ?')
        .run(done, total, message ?? null, job.id);
    };

    try {
      const result = await runner(job.payload, onProgress);
      this.finish(job.id, 'completed', result);
      logger.info(`Job #${job.id} (${job.kind}) completed`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.finish(job.id, 'failed', undefined, message);
      logger.error(`Job #${job.id} (${job.kind}) failed:`, error);
    }
  }

  private finish(
    id: number,
    status: 'completed' | 'failed',
    result?: unknown,
    error?: string
  ): void {
    this.db
      .prepare(
        "UPDATE jobs SET status = ?, result = ?, error = ?, progress = CASE WHEN ? = 'completed' THEN 100 ELSE progress END, finished_at = CURRENT_TIMESTAMP WHERE id = ?"
      )
      .run(status, result === undefined ? null : JSON.stringify(result), error ?? null, status, id);
  }

  /** Ish holatini olish (polling uchun) */
  getJob(id: number): JobRow | null {
    const row = this.db
      .prepare('SELECT * FROM jobs WHERE id = ?')
      .get(id) as JobRow | undefined;
    return row ?? null;
  }

  /** Foydalanuvchining oxirgi ishlari */
  listJobs(userId: number, kind?: JobKind, limit = 20): JobRow[] {
    const rows = kind
      ? this.db
          .prepare('SELECT * FROM jobs WHERE user_id = ? AND kind = ? ORDER BY id DESC LIMIT ?')
          .all(userId, kind, limit)
      : this.db
          .prepare('SELECT * FROM jobs WHERE user_id = ? ORDER BY id DESC LIMIT ?')
          .all(userId, limit);
    return rows as JobRow[];
  }

  /** Eski tugallangan ishlarni tozalash (7 kundan eski) */
  cleanupOldJobs(days: number = 7): number {
    const info = this.db
      .prepare(
        "DELETE FROM jobs WHERE status IN ('completed','failed') AND created_at < datetime('now', ?)"
      )
      .run(`-${days} days`);
    return info.changes;
  }
}
