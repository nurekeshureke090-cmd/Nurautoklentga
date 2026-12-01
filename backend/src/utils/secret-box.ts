/**
 * Kalitlarni shifrlab saqlash (AES-256-GCM) — API kalitlar bazaga ochiq yozilmaydi.
 *
 * SECRET_KEY env bo'lmasa, ishlab chiqish uchun barqaror fallback ishlatiladi
 * (production'da albatta SECRET_KEY qo'ying).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { logger } from './logger.js';

function key(): Buffer {
  const raw = process.env.SECRET_KEY;
  if (!raw) {
    logger.warn('SECRET_KEY yo\'q — API kalitlar zaif kalit bilan shifrlanadi');
  }
  return createHash('sha256').update(raw || 'nurauto-dev-secret-key-change-me').digest();
}

/** Matn → `v1:iv:tag:cipher` (base64) */
export function encryptSecret(plain: string): string {
  if (!plain) return '';
  try {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key(), iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
  } catch (err) {
    logger.error('encryptSecret failed', err);
    return '';
  }
}

/** Shifrlangan matnni ochish (buzilgan bo'lsa bo'sh satr) */
export function decryptSecret(payload: string): string {
  if (!payload) return '';
  if (!payload.startsWith('v1:')) return payload; // eski/ochiq qiymat
  try {
    const [, ivB64 = '', tagB64 = '', dataB64 = ''] = payload.split(':');
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const dec = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
    return dec.toString('utf8');
  } catch (err) {
    logger.error('decryptSecret failed', err);
    return '';
  }
}

/** Kalitni maskalash: `AIzaSy...7f3a` ko'rinishida */
export function maskSecret(plain: string): string {
  if (!plain) return '';
  if (plain.length <= 8) return '••••';
  return `${plain.slice(0, 6)}••••${plain.slice(-4)}`;
}
