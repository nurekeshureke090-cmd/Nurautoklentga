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
  mergeCloudSettings: (settings: Record<string, unknown>) => void;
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

  const restoredFingerprint = useRef('');
  /** Restore missing connection fields only; never replace existing local values. */
  const mergeCloudSettings = useCallback((cloud: Record<string, unknown>) => setState(current => {
    const incoming = cloud.apiKeys && typeof cloud.apiKeys === 'object' && !Array.isArray(cloud.apiKeys) ? cloud.apiKeys as Record<string, unknown> : {};
    const apiKeys = { ...current.apiKeys };
    for (const key of Object.keys(apiKeys) as Array<keyof ApiKeys>) {
      if (!apiKeys[key] && typeof incoming[key] === 'string') apiKeys[key] = incoming[key] as string;
    }
    if (apiKeys.geminiKey !== current.apiKeys.geminiKey || apiKeys.groqKey !== current.apiKeys.groqKey) restoredFingerprint.current = `${apiKeys.geminiKey.trim()}|${apiKeys.groqKey.trim()}`;
    const voices = [...current.voices];
    if (Array.isArray(cloud.voices)) for (const item of cloud.voices) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.voiceId === 'string' && typeof item.language === 'string' && typeof item.createdAt === 'number' && !voices.some(v=>v.id===item.id)) voices.push(item as SavedVoice);
    }
    const characters = [...current.characters];
    if (Array.isArray(cloud.characters)) for (const item of cloud.characters) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.createdAt === 'number' && !characters.some(c=>c.id===item.id)) characters.push({id:item.id,name:item.name,createdAt:item.createdAt,imageDataUrl:''});
    }
    // Restore preferences only where the current value is still the default.
    const language = current.language === DEFAULTS.language && ['uz','ru','en'].includes(String(cloud.language)) ? cloud.language as AppLanguage : current.language;
    const theme = current.theme === DEFAULTS.theme && ['dark','light','system'].includes(String(cloud.theme)) ? cloud.theme as AppTheme : current.theme;
    return { ...current, apiKeys, voices, characters, language, theme,
      workingFolder:current.workingFolder === DEFAULTS.workingFolder && typeof cloud.workingFolder === 'string' ? cloud.workingFolder : current.workingFolder,
      licenseKey:current.licenseKey || (typeof cloud.licenseKey === 'string' ? cloud.licenseKey : '') };
  }), []);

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
    if (restoredFingerprint.current === fingerprint) { restoredFingerprint.current = ''; syncedRef.current = fingerprint; return; }
    if (syncedRef.current === fingerprint) return;

    const timer = setTimeout(() => {
      syncedRef.current = fingerprint;
      // `geminiKey` — serverdagi umumiy matn kaliti (Gemini yoki bepul Groq),
      // `groqKey` — Groq zaxirasi uchun alohida
      settingsApi
        .saveAiKeys({ ...(gemini ? {geminiKey:gemini} : {}), ...(groq ? {groqKey:groq} : {}) })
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
        mergeCloudSettings,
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
