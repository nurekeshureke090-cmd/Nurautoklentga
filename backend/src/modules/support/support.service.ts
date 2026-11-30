import { supportQueries } from '../../database/queries.js';
import { logger } from '../../utils/logger.js';

export interface NewSupportMessage {
  userId: number | null;
  email: string | null;
  category: string;
  subject: string | null;
  message: string;
  ip?: string | null;
  userAgent?: string | null;
}

export class SupportService {
  saveMessage(data: NewSupportMessage): { id: number } {
    const result = supportQueries.create.run(
      data.userId,
      data.email,
      data.category,
      data.subject,
      data.message
    );
    const id = result.lastInsertRowid as number;

    // Har bir xabar log faylga ham yoziladi
    logger.info('SUPPORT message saved', {
      id,
      category: data.category,
      email: data.email,
      message: data.message.slice(0, 500),
      ip: data.ip ?? undefined,
      userAgent: data.userAgent ?? undefined,
    });

    return { id };
  }

  logError(source: string, message: string, meta: {
    stack?: string;
    url?: string;
    userAgent?: string;
    level?: string;
  }): void {
    logger.error(`[${source}] ${meta.url ? `${meta.url} — ` : ''}${message}`, {
      source,
      stack: meta.stack,
      userAgent: meta.userAgent,
    });
  }

  listMessages(status?: string) {
    const rows = status
      ? supportQueries.findByStatus.all(status)
      : supportQueries.findAll.all();
    return rows;
  }

  setStatus(id: number, status: string): void {
    supportQueries.setStatus.run(status, id);
  }
}
