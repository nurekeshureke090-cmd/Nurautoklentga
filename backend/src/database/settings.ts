import type Database from 'better-sqlite3';

let schemaReady = false;

/**
 * Oddiy key-value sozlamalar jadvali.
 * migrations.ts ga tegmaymiz — chunki u faqat yangi bazalarda ishlaydi,
 * bu esa mavjud bazada ham jadvalni o'zi yaratib oladi.
 */
function ensureSchema(db: Database.Database): void {
  if (schemaReady) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  schemaReady = true;
}

export function getSetting(db: Database.Database, key: string): string | null {
  ensureSchema(db);
  const row = db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(db: Database.Database, key: string, value: string): void {
  ensureSchema(db);
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
  ).run(key, value);
}
