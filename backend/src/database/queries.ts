import { getDatabaseSafe } from './resilient.js';
import type { Statement } from 'better-sqlite3';

/**
 * Serverless muhitda SQLite bo'lmasligi mumkin. Bunda so'rovlar "no-op" bo'ladi:
 * chaqiruv `.run()` → `{ changes: 0 }`, `.get()` → `undefined`, `.all()` → `[]`.
 * Bu `auth` va `support` modullarini yiqilishdan saqlaydi (DB yo'q bo'lsa ham API tirik).
 */
function noopStatement(): Statement {
  const run = () => ({ changes: 0, lastInsertRowid: 0 });
  return {
    run,
    get: () => undefined,
    all: () => [],
    iterate: () => [][Symbol.iterator](),
    pluck: () => noopStatement(),
    expand: () => noopStatement(),
    raw: () => noopStatement(),
    columns: () => [],
    bind: () => noopStatement(),
    source: '',
    reader: false,
    readonly: true,
    busy: false,
  } as unknown as Statement;
}

const db = getDatabaseSafe();
const stmt = (sql: string): Statement => {
  if (!db) return noopStatement();
  try {
    return db.prepare(sql);
  } catch {
    return noopStatement();
  }
};

// User queries
export const userQueries: {
  create: Statement;
  findByGoogleId: Statement;
  findByEmail: Statement;
  findById: Statement;
  update: Statement;
} = {
  create: stmt(`
    INSERT INTO users (google_id, email, name, avatar)
    VALUES (?, ?, ?, ?)
  `),

  findByGoogleId: stmt(`
    SELECT * FROM users WHERE google_id = ?
  `),

  findByEmail: stmt(`
    SELECT * FROM users WHERE email = ?
  `),

  findById: stmt(`
    SELECT * FROM users WHERE id = ?
  `),

  update: stmt(`
    UPDATE users 
    SET name = ?, avatar = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
};

// Session queries
export const sessionQueries: {
  create: Statement;
  findByRefreshToken: Statement;
  findByUserId: Statement;
  delete: Statement;
  deleteByUserId: Statement;
  deleteExpired: Statement;
} = {
  create: stmt(`
    INSERT INTO sessions (user_id, refresh_token, expires_at)
    VALUES (?, ?, ?)
  `),

  findByRefreshToken: stmt(`
    SELECT * FROM sessions WHERE refresh_token = ?
  `),

  findByUserId: stmt(`
    SELECT * FROM sessions WHERE user_id = ?
  `),

  delete: stmt(`
    DELETE FROM sessions WHERE refresh_token = ?
  `),

  deleteByUserId: stmt(`
    DELETE FROM sessions WHERE user_id = ?
  `),

  deleteExpired: stmt(`
    DELETE FROM sessions WHERE expires_at < CURRENT_TIMESTAMP
  `),
};

// YouTube queries
export const youtubeQueries: {
  create: Statement;
  findByUserId: Statement;
  findByChannelId: Statement;
  update: Statement;
  updateTokens: Statement;
  delete: Statement;
  deleteByUserId: Statement;
} = {
  create: stmt(`
    INSERT INTO youtube_accounts (
      user_id, channel_id, channel_name, channel_handle,
      thumbnail, subscriber_count, access_token, refresh_token, token_expiry
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),

  findByUserId: stmt(`
    SELECT * FROM youtube_accounts WHERE user_id = ?
  `),

  findByChannelId: stmt(`
    SELECT * FROM youtube_accounts WHERE channel_id = ?
  `),

  update: stmt(`
    UPDATE youtube_accounts 
    SET channel_name = ?, channel_handle = ?, thumbnail = ?, subscriber_count = ?
    WHERE user_id = ?
  `),

  updateTokens: stmt(`
    UPDATE youtube_accounts 
    SET access_token = ?, refresh_token = ?, token_expiry = ?
    WHERE user_id = ?
  `),  delete: stmt(`
    DELETE FROM youtube_accounts WHERE user_id = ?`),

  deleteByUserId: stmt(`
    DELETE FROM youtube_accounts WHERE user_id = ?`),
};

// Support messages queries (admin aloqa sahifasi uchun)
export const supportQueries: {
  create: Statement;
  findAll: Statement;
  findByStatus: Statement;
  setStatus: Statement;
  delete: Statement;
} = {
  create: stmt(`
    INSERT INTO support_messages (user_id, email, category, subject, message)
    VALUES (?, ?, ?, ?, ?)
  `),

  findAll: stmt(`
    SELECT * FROM support_messages ORDER BY created_at DESC LIMIT 200
  `),

  findByStatus: stmt(`
    SELECT * FROM support_messages WHERE status = ? ORDER BY created_at DESC LIMIT 200
  `),

  setStatus: stmt(`
    UPDATE support_messages SET status = ? WHERE id = ?
  `),

  delete: stmt(`
    DELETE FROM support_messages WHERE id = ?
  `),
};