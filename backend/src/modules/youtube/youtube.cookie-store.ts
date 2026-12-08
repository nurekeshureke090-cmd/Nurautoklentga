/**
 * Bazasiz (Vercel serverless) muhitda YouTube ulanishini saqlash.
 *
 * Muammo: Vercel'da `better-sqlite3` o'rnatilmaydi, `youtubeQueries` no-op bo'ladi.
 * Callback Google'dan token olardi, lekin `saveYouTubeAccount` hech narsa yoza olmasdi
 * ("Failed to save YouTube account") — foydalanuvchi ulayotgandek ko'rinardi, ammo
 * ulanish hech qayerda saqlanmasdi.
 *
 * Yechim: baza yo'q bo'lsa, hisob (refresh_token bilan) AES-256-GCM bilan shifrlanib
 * httpOnly cookie'da saqlanadi. Har bir /youtube so'rovi AsyncLocalStorage orqali shu
 * cookie'ni o'qiydi; token yangilansa yoki uzilsa — cookie ham yangilanadi.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';
import { isDatabaseAvailable } from '../../database/resilient.js';
import { decryptSecret, encryptSecret } from '../../utils/secret-box.js';
import type { YouTubeAccount } from './youtube.types.js';

export const YT_COOKIE = 'nurauto_yt_account';
const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000; // 180 kun

interface CookieContext {
  res: Response;
  account: YouTubeAccount | null;
}

const storage = new AsyncLocalStorage<CookieContext>();

/** Cookie rejimi: baza yo'q bo'lgandagina ishlatiladi */
export function cookieStoreActive(): boolean {
  return !isDatabaseAvailable() && storage.getStore() !== undefined;
}

export function parseAccountCookie(raw: unknown): YouTubeAccount | null {
  if (typeof raw !== 'string' || !raw.startsWith('v1:')) return null;
  const plain = decryptSecret(raw);
  if (!plain) return null;
  try {
    const parsed = JSON.parse(plain) as YouTubeAccount;
    if (!parsed || typeof parsed.channel_id !== 'string' || typeof parsed.user_id !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function cookieOptions(req: Request) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
  return { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' };
}

/** /youtube routeriga ulanadi: har bir so'rov uchun cookie kontekstini ochadi */
export function youtubeCookieContext(req: Request, res: Response, next: NextFunction): void {
  if (isDatabaseAvailable()) {
    next();
    return;
  }
  const account = parseAccountCookie((req as Request & { cookies?: Record<string, unknown> }).cookies?.[YT_COOKIE]);
  const ctx: CookieContext = { res, account };
  // Javob yuborilishidan oldin cookie yozilishi uchun `res` ni kontekstda saqlaymiz
  (res.locals as Record<string, unknown>).ytCookieOptions = cookieOptions(req);
  storage.run(ctx, () => next());
}

/** Joriy foydalanuvchining cookie'dagi hisobi (boshqa foydalanuvchiniki bo'lsa — null) */
export function getCookieAccount(userId: number): YouTubeAccount | null {
  const ctx = storage.getStore();
  if (!ctx?.account) return null;
  return Number(ctx.account.user_id) === Number(userId) ? ctx.account : null;
}

export function setCookieAccount(account: YouTubeAccount | null): void {
  const ctx = storage.getStore();
  if (!ctx) return;
  ctx.account = account;
  const options = (ctx.res.locals as Record<string, unknown>).ytCookieOptions as ReturnType<typeof cookieOptions>;
  if (ctx.res.headersSent) return;
  if (!account) {
    ctx.res.clearCookie(YT_COOKIE, options);
    return;
  }
  const payload = encryptSecret(JSON.stringify(account));
  if (!payload) throw new Error('YouTube hisobini shifrlab bo‘lmadi');
  ctx.res.cookie(YT_COOKIE, payload, { ...options, maxAge: MAX_AGE_MS });
}
