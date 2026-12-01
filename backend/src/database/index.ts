import type BetterSqlite3 from 'better-sqlite3';
import path from 'path';
import { createRequire } from 'node:module';
import { createTables } from './migrations.js';

let dbInstance: BetterSqlite3.Database | null = null;

/**
 * `better-sqlite3` — native modul. Vercel kabi serverless muhitlarda u o'rnatilmaydi
 * (yoki native binding bo'lmaydi). Shu sababli uni dinamik yuklaymiz: modul yo'q bo'lsa
 * `null` qaytadi, ilova esa bazaga bog'liq bo'lmagan qismlar bilan ishlashda davom etadi
 * (`getDatabaseSafe()` ni ko'ring).
 */
function loadDatabaseCtor(): typeof BetterSqlite3 | null {
  try {
    const anchor = path.join(process.cwd(), 'package.json');
    const req = createRequire(anchor);
    return req('better-sqlite3') as typeof BetterSqlite3;
  } catch {
    return null;
  }
}

export function getDatabase(): BetterSqlite3.Database {
  if (!dbInstance) {
    const Ctor = loadDatabaseCtor();
    if (!Ctor) {
      throw new Error(
        "better-sqlite3 topilmadi — bu muhitda SQLite o'rnatilmagan (serverless). DB o'chirilgan rejim."
      );
    }

    // Serverless (Vercel) muhitida faqat /tmp yoziladi — DB_DIR shu yerni ko'rsatadi.
    // Oddiy serverda DB_DIR bo'sh bo'ladi va fayl loyiha ildizida qoladi.
    const baseDir = process.env.DB_DIR?.trim() ? process.env.DB_DIR.trim() : process.cwd();
    const dbPath = path.join(baseDir, 'nurauto.db');
    dbInstance = new Ctor(dbPath);

    // Enable foreign keys
    dbInstance.pragma('foreign_keys = ON');

    // Create tables if they don't exist
    createTables(dbInstance);

    console.log('Database connected successfully');
  }

  return dbInstance;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    console.log('Database connection closed');
  }
}
