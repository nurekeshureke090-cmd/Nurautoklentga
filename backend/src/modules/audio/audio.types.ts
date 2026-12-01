import { z } from 'zod';

export type SupportedLanguage = 'uz' | 'en' | 'ru' | 'es';

export const VOICES: Record<SupportedLanguage, Array<{
  id: string;
  name: string;
  gender: 'Male' | 'Female';
  description: string;
  pollyVoice?: string;
  googleTl?: string;
}>> = {
  uz: [
    { id: 'uz-UZ-MadinaNeural', name: 'Madina (Neural)', gender: 'Female', description: "O'zbekcha, tabiiy ayol ovozi", googleTl: 'uz' },
    { id: 'uz-UZ-SardorNeural', name: 'Sardor (Neural)', gender: 'Male', description: "O'zbekcha, chuqur erkak ovozi", googleTl: 'uz' },
  ],
  en: [
    { id: 'en-US-ChristopherNeural', name: 'Christopher (Narrator)', gender: 'Male', description: 'US, erkak, hikoyachi / kino', pollyVoice: 'Matthew', googleTl: 'en-US' },
    { id: 'en-US-EmmaMultilingualNeural', name: 'Emma (Multilingual)', gender: 'Female', description: 'US, ayol, tabiiy multilingual', pollyVoice: 'Joanna', googleTl: 'en-US' },
    { id: 'en-US-GuyNeural', name: 'Guy (Deep)', gender: 'Male', description: 'US, erkak, iliq va jiddiy', pollyVoice: 'Joey', googleTl: 'en-US' },
    { id: 'en-US-AriaNeural', name: 'Aria (Studio)', gender: 'Female', description: 'US, ayol, professional studiya', pollyVoice: 'Salli', googleTl: 'en-US' },
    { id: 'en-GB-RyanNeural', name: 'Ryan (British)', gender: 'Male', description: 'UK, Britaniya erkak ovozi', pollyVoice: 'Brian', googleTl: 'en-GB' },
  ],
  ru: [
    { id: 'ru-RU-DmitryNeural', name: 'Dmitry (Диктор)', gender: 'Male', description: 'RU, erkak, chuqur hikoyachi', pollyVoice: 'Maxim', googleTl: 'ru' },
    { id: 'ru-RU-SvetlanaNeural', name: 'Svetlana (Естественный)', gender: 'Female', description: 'RU, ayol, tabiiy', pollyVoice: 'Tatyana', googleTl: 'ru' },
    { id: 'ru-RU-DariyaNeural', name: 'Dariya (Студия)', gender: 'Female', description: 'RU, ayol, yosh va aniq', pollyVoice: 'Tatyana', googleTl: 'ru' },
  ],
  es: [
    { id: 'es-ES-AlvaroNeural', name: 'Alvaro (Narrador)', gender: 'Male', description: 'ES, erkak, chuqur ovoz', pollyVoice: 'Enrique', googleTl: 'es-ES' },
    { id: 'es-ES-ElviraNeural', name: 'Elvira (Natural)', gender: 'Female', description: 'ES, ayol, tabiiy', pollyVoice: 'Conchita', googleTl: 'es-ES' },
    { id: 'es-MX-DaliaNeural', name: 'Dalia (México)', gender: 'Female', description: 'MX, ayol, Lotin Amerikasi', pollyVoice: 'Mia', googleTl: 'es-MX' },
  ],
};

export interface AudioGenerationRequest {
  script: any;
  voice?: string;
  language?: SupportedLanguage;
  rate?: string;
  volume?: string;
  pitch?: string;
}

export interface AudioPart {
  part: number;
  text: string;
  voice: string;
  language: string;
  audioPath: string;
  audioUrl?: string;
  duration?: number;
  format: string;
  size: number;
  chunks?: number;
}

export interface AudioGenerationResponse {
  parts: AudioPart[];
  totalParts: number;
  totalSize: number;
  language: string;
  generatedAt: string;
}

export const AudioGenerationSchema = z.object({
  script: z.any().optional(),
  voice: z.string().optional(),
  language: z.enum(['uz', 'en', 'ru', 'es']).optional().default('uz'),
  rate: z.string().optional(),
  volume: z.string().optional(),
  pitch: z.string().optional(),
});

export const DemoGenerationSchema = z.object({
  voice: z.string().min(1),
  language: z.enum(['uz', 'en', 'ru', 'es']).optional(),
  text: z.string().max(10000).optional(),
});

export const DEMO_TEXTS: Record<SupportedLanguage, string> = {
  uz: "Salom! Bu NurAuto studiyasining yangi bepul ovoz generatori. Men sizning YouTube videolaringiz uchun ssenariylarni tabiiy va ravon o'qib bera olaman.",
  en: 'Hello, this is a sample of my voice for your YouTube videos. I can narrate your content with natural intonation.',
  ru: 'Здравствуйте, это пример моего голоса для ваших YouTube видео. Я могу озвучить ваш контент с естественной интонацией.',
  es: 'Hola, esta es una muestra de mi voz para tus videos de YouTube. Puedo narrar tu contenido con entonación natural.',
};

export type AudioGenerationInput = z.infer<typeof AudioGenerationSchema>;
export type DemoGenerationInput = z.infer<typeof DemoGenerationSchema>;
