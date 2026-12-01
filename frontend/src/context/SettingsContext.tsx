'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback, type ReactNode } from 'react';
import { parseLicenseKey, PLAN_SERVICES, type LicensePlan, type LicenseInfo } from '@/lib/license';
import { settingsApi } from '@/lib/api';

export type AppLanguage = 'uz' | 'ru' | 'en';
export type AppTheme = 'dark' | 'light' | 'system';

export interface SavedVoice {
  id: string;
  name: string;
  voiceId: string;
  language: string;
  createdAt: number;
}

export interface SavedCharacter {
  id: string;
  name: string;
  imageDataUrl: string;
  createdAt: number;
}

export interface ApiKeys {
  openrouter: string;
  googleFlow: string;
  unlimitedVeo: string;
  nurVoice: string;
  pixels: string;
  /** YouTube Data API v3 kaliti — kanal tahlili uchun */
  youtubeApiKey: string;
  /** Gemini (AI) kaliti — transkript tahlili uchun */
  geminiKey: string;
  /** Groq (bepul) kaliti — Gemini ishlamasa matn vazifalari uchun zaxira */
  groqKey: string;
  /** Google OAuth client ID (youtube ulash uchun; secret brauzerga tushmaydi) */
  googleClientId: string;
}

interface SettingsContextType {
  language: AppLanguage;
  setLanguage: (l: AppLanguage) => void;
  theme: AppTheme;
  setTheme: (t: AppTheme) => void;
  resolvedTheme: 'dark' | 'light';
  workingFolder: string;
  setWorkingFolder: (v: string) => void;
  licenseKey: string;
  setLicenseKey: (v: string) => void;
  isLicensed: boolean;
  license: LicenseInfo;
  plan: LicensePlan | null;
  planServices: Array<'openrouter' | 'googleFlow' | 'unlimitedVeo' | 'nurVoice'>;
  /** Tanlangan tarifda xizmat ochiqmi */
  hasService: (k: 'openrouter' | 'googleFlow' | 'unlimitedVeo' | 'nurVoice') => boolean;
  apiKeys: ApiKeys;
  setApiKey: (k: keyof ApiKeys, v: string) => void;
  voices: SavedVoice[];
  addVoice: (v: Omit<SavedVoice, 'id' | 'createdAt'>) => void;
  removeVoice: (id: string) => void;
  characters: SavedCharacter[];
  addCharacter: (c: Omit<SavedCharacter, 'id' | 'createdAt'>) => void;
  removeCharacter: (id: string) => void;
  musicFileName: string;
  setMusicFileName: (v: string) => void;
  musicEnabled: boolean;
  setMusicEnabled: (v: boolean) => void;
  subscribeReminder: boolean;
  setSubscribeReminder: (v: boolean) => void;
  lastSavedAt: number | null;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

const LS_KEY = 'nurauto_settings_v1';

interface Persisted {
  language: AppLanguage;
  theme: AppTheme;
  workingFolder: string;
  licenseKey: string;
  apiKeys: ApiKeys;
  voices: SavedVoice[];
  characters: SavedCharacter[];
  musicFileName: string;
  musicEnabled: boolean;
  subscribeReminder: boolean;
}

const DEFAULTS: Persisted = {
  language: 'uz',
  theme: 'dark',
  workingFolder: '/NurAuto/Loyihalar',
  licenseKey: '',
  apiKeys: {
    openrouter: '',
    googleFlow: '',
    unlimitedVeo: '',
    nurVoice: '',
    pixels: '',
    youtubeApiKey: '',
    geminiKey: '',
    groqKey: '',
    googleClientId: '',
  },
  voices: [],
  characters: [],
  musicFileName: '',
  musicEnabled: false,
  subscribeReminder: true,
};

function load(): Persisted {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULTS, ...parsed, apiKeys: { ...DEFAULTS.apiKeys, ...(parsed.apiKeys ?? {}) } };
  } catch {
    return DEFAULTS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(() => load());
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>('dark');

  // Avto-saqlash: o'zgarish darhol localStorage'ga yoziladi (Saqlash tugmasi yo'q)
  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      setLastSavedAt(Date.now());
    } catch {}
  }, [state]);

  // Tema qo'llash
  useEffect(() => {
    const apply = () => {
      let resolved: 'dark' | 'light' = 'dark';
      if (state.theme === 'light') resolved = 'light';
      else if (state.theme === 'system') {
        resolved = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
      }
      setResolvedTheme(resolved);
      document.documentElement.setAttribute('data-theme', resolved);
    };
    apply();
    if (state.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [state.theme]);

  const setLanguage = useCallback((language: AppLanguage) => setState((s) => ({ ...s, language })), []);
  const setTheme = useCallback((theme: AppTheme) => setState((s) => ({ ...s, theme })), []);
  const setWorkingFolder = useCallback((workingFolder: string) => setState((s) => ({ ...s, workingFolder })), []);
  const setLicenseKey = useCallback((licenseKey: string) => setState((s) => ({ ...s, licenseKey })), []);
  const setApiKey = useCallback((k: keyof ApiKeys, v: string) => setState((s) => ({ ...s, apiKeys: { ...s.apiKeys, [k]: v } })), []);

  const addVoice = useCallback((v: Omit<SavedVoice, 'id' | 'createdAt'>) => {
    setState((s) => ({
      ...s,
      voices: [{ ...v, id: `voice-${Date.now()}`, createdAt: Date.now() }, ...s.voices],
    }));
  }, []);
  const removeVoice = useCallback((id: string) => setState((s) => ({ ...s, voices: s.voices.filter((v) => v.id !== id) })), []);

  const addCharacter = useCallback((c: Omit<SavedCharacter, 'id' | 'createdAt'>) => {
    setState((s) => ({
      ...s,
      characters: [{ ...c, id: `char-${Date.now()}`, createdAt: Date.now() }, ...s.characters],
    }));
  }, []);
  const removeCharacter = useCallback((id: string) => setState((s) => ({ ...s, characters: s.characters.filter((c) => c.id !== id) })), []);

  const setMusicFileName = useCallback((musicFileName: string) => setState((s) => ({ ...s, musicFileName })), []);
  const setMusicEnabled = useCallback((musicEnabled: boolean) => setState((s) => ({ ...s, musicEnabled })), []);
  const setSubscribeReminder = useCallback((subscribeReminder: boolean) => setState((s) => ({ ...s, subscribeReminder })), []);

  /**
   * API kalitlarni serverga avtomatik uzatish.
   *
   * Kalitlar localStorage'da saqlanadi, lekin AI qadamlar (ssenariy, tahlil, kanal
   * analizi) SERVERDA bajariladi — server esa kalitni `/settings` orqali oladi
   * (AES-256-GCM bilan shifrlanadi). Ilgari kalit faqat brauzerda qolib ketardi va
   * server "kalit yo'q" deb javob berardi.
   */
  const syncedRef = useRef<string>('');
  useEffect(() => {
    const gemini = state.apiKeys.geminiKey.trim();
    const groq = state.apiKeys.groqKey.trim();
    if (!gemini && !groq) return;

    const fingerprint = `${gemini}|${groq}`;
    if (syncedRef.current === fingerprint) return;

    const timer = setTimeout(() => {
      syncedRef.current = fingerprint;
      // `geminiKey` — serverdagi umumiy matn kaliti (Gemini yoki bepul Groq),
      // `groqKey` — Groq zaxirasi uchun alohida
      settingsApi
        .saveAiKeys({ geminiKey: gemini || groq, groqKey: groq })
        .catch(() => {
          // serverga yozilmasa ham UI ishlashda davom etadi (keyingi o'zgarishda qayta urinadi)
          syncedRef.current = '';
        });
    }, 800);

    return () => clearTimeout(timer);
  }, [state.apiKeys.geminiKey, state.apiKeys.groqKey]);

  const license = useMemo(() => parseLicenseKey(state.licenseKey), [state.licenseKey]);
  const isLicensed = license.valid;
  const plan = license.plan;
  const planServices = plan ? PLAN_SERVICES[plan] : [];
  const hasService = useCallback(
    (k: 'openrouter' | 'googleFlow' | 'unlimitedVeo' | 'nurVoice') => planServices.includes(k),
    [planServices]
  );

  return (
    <SettingsContext.Provider
      value={{
        language: state.language,
        setLanguage,
        theme: state.theme,
        setTheme,
        resolvedTheme,
        workingFolder: state.workingFolder,
        setWorkingFolder,
        licenseKey: state.licenseKey,
        setLicenseKey,
        isLicensed,
        license,
        plan,
        planServices,
        hasService,
        apiKeys: state.apiKeys,
        setApiKey,
        voices: state.voices,
        addVoice,
        removeVoice,
        characters: state.characters,
        addCharacter,
        removeCharacter,
        musicFileName: state.musicFileName,
        setMusicFileName,
        musicEnabled: state.musicEnabled,
        setMusicEnabled,
        subscribeReminder: state.subscribeReminder,
        setSubscribeReminder,
        lastSavedAt,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
