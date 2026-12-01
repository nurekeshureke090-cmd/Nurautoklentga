/**
 * Foydalanuvchi sozlamalari — API kalitlar, ishchi papka, til/tema.
 *
 * `data/user-settings.json` faylida saqlanadi. API kalitlar AES-256-GCM bilan
 * shifrlanadi (utils/secret-box). UI'ga hech qachon ochiq kalit qaytmaydi.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { logger } from '../../utils/logger.js';
import { decryptSecret, encryptSecret, maskSecret } from '../../utils/secret-box.js';

export const SECRET_FIELDS = ['youtubeApiKey', 'openrouterKey', 'geminiKey', 'flowKey', 'veoKey', 'voiceKey'] as const;
export type SecretField = (typeof SECRET_FIELDS)[number];

export interface UserSettings {
  language?: 'uz' | 'ru' | 'en';
  theme?: 'dark' | 'light' | 'system';
  workingFolder?: string;
  licenseKey?: string;
  /** Shifrlangan qiymatlar */
  secrets?: Partial<Record<SecretField, string>>;
  updatedAt?: string;
}

type Store = Record<string, UserSettings>;

const FILE = process.env.USER_SETTINGS_PATH || join(process.cwd(), 'data', 'user-settings.json');

function readStore(): Store {
  try {
    if (!existsSync(FILE)) return {};
    const raw = readFileSync(FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Store) : {};
  } catch (err) {
    logger.warn('user-settings read failed', { err: String(err) });
    return {};
  }
}

function writeStore(store: Store): void {
  try {
    const dir = dirname(FILE);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    logger.error('user-settings write failed', err);
  }
}

export class SettingsService {
  private store(): Store {
    return readStore();
  }

  /** UI uchun xavfsiz ko'rinish: kalitlar maskalangan */
  publicSettings(userId: string) {
    const s = this.store()[userId] ?? {};
    const secrets: Record<string, { set: boolean; masked: string }> = {};
    for (const field of SECRET_FIELDS) {
      const enc = s.secrets?.[field];
      const plain = enc ? decryptSecret(enc) : '';
      secrets[field] = { set: Boolean(plain), masked: plain ? maskSecret(plain) : '' };
    }
    return {
      language: s.language ?? 'uz',
      theme: s.theme ?? 'dark',
      workingFolder: s.workingFolder ?? '',
      licenseKey: s.licenseKey ?? '',
      secrets,
      updatedAt: s.updatedAt ?? null,
    };
  }

  /** Yangilash — bo'sh string yuborilsa kalit o'chiriladi */
  update(userId: string, patch: Partial<UserSettings> & { secrets?: Partial<Record<SecretField, string>> }) {
    const all = this.store();
    const current = all[userId] ?? {};

    const next: UserSettings = {
      ...current,
      language: patch.language ?? current.language,
      theme: patch.theme ?? current.theme,
      workingFolder: patch.workingFolder ?? current.workingFolder,
      licenseKey: patch.licenseKey ?? current.licenseKey,
      secrets: { ...(current.secrets ?? {}) },
      updatedAt: new Date().toISOString(),
    };

    if (patch.secrets) {
      for (const field of SECRET_FIELDS) {
        const value = patch.secrets[field];
        if (value === undefined) continue;
        if (value === '') delete next.secrets![field];
        else next.secrets![field] = encryptSecret(value);
      }
    }

    all[userId] = next;
    writeStore(all);
    return this.publicSettings(userId);
  }

  /**
   * Hal qilish tartibi: foydalanuvchi kaliti → env kaliti.
   * `youtubeApiKey` uchun `YOUTUBE_API_KEY`, `geminiKey` uchun `GEMINI_API_KEY`.
   */
  resolveSecret(userId: string | null, field: SecretField): string {
    const envName: Record<SecretField, string> = {
      youtubeApiKey: 'YOUTUBE_API_KEY',
      openrouterKey: 'OPENROUTER_API_KEY',
      geminiKey: 'GEMINI_API_KEY',
      flowKey: 'GOOGLE_FLOW_API_KEY',
      veoKey: 'UNLIMITED_VEO_API_KEY',
      voiceKey: 'VOICE_API_KEY',
    };

    if (userId) {
      const enc = this.store()[userId]?.secrets?.[field];
      if (enc) {
        const plain = decryptSecret(enc);
        if (plain) return plain;
      }
    }
    return process.env[envName[field]] || '';
  }
}

export const settingsService = new SettingsService();
