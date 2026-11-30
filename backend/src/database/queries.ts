import { getDatabase } from './index.js';
import type { Statement } from 'better-sqlite3';

const db = getDatabase();

// User queries
export const userQueries: {
  create: Statement;
  findByGoogleId: Statement;
  findByEmail: Statement;
  findById: Statement;
  update: Statement;
} = {
  create: db.prepare(`
    INSERT INTO users (google_id, email, name, avatar)
    VALUES (?, ?, ?, ?)
  `),

  findByGoogleId: db.prepare(`
    SELECT * FROM users WHERE google_id = ?
  `),

  findByEmail: db.prepare(`
    SELECT * FROM users WHERE email = ?
  `),

  findById: db.prepare(`
    SELECT * FROM users WHERE id = ?
  `),

  update: db.prepare(`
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
  create: db.prepare(`
    INSERT INTO sessions (user_id, refresh_token, expires_at)
    VALUES (?, ?, ?)
  `),

  findByRefreshToken: db.prepare(`
    SELECT * FROM sessions WHERE refresh_token = ?
  `),

  findByUserId: db.prepare(`
    SELECT * FROM sessions WHERE user_id = ?
  `),

  delete: db.prepare(`
    DELETE FROM sessions WHERE refresh_token = ?
  `),

  deleteByUserId: db.prepare(`
    DELETE FROM sessions WHERE user_id = ?
  `),

  deleteExpired: db.prepare(`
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
  create: db.prepare(`
    INSERT INTO youtube_accounts (
      user_id, channel_id, channel_name, channel_handle,
      thumbnail, subscriber_count, access_token, refresh_token, token_expiry
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),

  findByUserId: db.prepare(`
    SELECT * FROM youtube_accounts WHERE user_id = ?
  `),

  findByChannelId: db.prepare(`
    SELECT * FROM youtube_accounts WHERE channel_id = ?
  `),

  update: db.prepare(`
    UPDATE youtube_accounts 
    SET channel_name = ?, channel_handle = ?, thumbnail = ?, subscriber_count = ?
    WHERE user_id = ?
  `),

  updateTokens: db.prepare(`
    UPDATE youtube_accounts 
    SET access_token = ?, refresh_token = ?, token_expiry = ?
    WHERE user_id = ?
  `),  delete: db.prepare(`
    DELETE FROM youtube_accounts WHERE user_id = ?`),

  deleteByUserId: db.prepare(`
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
  create: db.prepare(`
    INSERT INTO support_messages (user_id, email, category, subject, message)
    VALUES (?, ?, ?, ?, ?)
  `),

  findAll: db.prepare(`
    SELECT * FROM support_messages ORDER BY created_at DESC LIMIT 200
  `),

  findByStatus: db.prepare(`
    SELECT * FROM support_messages WHERE status = ? ORDER BY created_at DESC LIMIT 200
  `),

  setStatus: db.prepare(`
    UPDATE support_messages SET status = ? WHERE id = ?
  `),

  delete: db.prepare(`
    DELETE FROM support_messages WHERE id = ?
  `),
};