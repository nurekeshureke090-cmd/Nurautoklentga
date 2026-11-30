import { z } from 'zod';

export type SupportedLanguage = 'en' | 'ru' | 'es';

export const VOICES: Record<SupportedLanguage, Array<{
  id: string;
  name: string;
  gender: 'Male' | 'Female';
  description: string;
}>> = {
  en: [
    { id: 'en-US-EmmaMultilingualNeural', name: 'Emma', gender: 'Female', description: 'US, ayol, multilingual' },
    { id: 'en-US-GuyNeural', name: 'Guy', gender: 'Male', description: 'US, erkak, iliq' },
    { id: 'en-US-AriaNeural', name: 'Aria', gender: 'Female', description: 'US, ayol, professional' },
  ],
  ru: [
    { id: 'ru-RU-SvetlanaNeural', name: 'Svetlana', gender: 'Female', description: 'RU, ayol' },
    { id: 'ru-RU-DmitryNeural', name: 'Dmitry', gender: 'Male', description: 'RU, erkak' },
    { id: 'ru-RU-DariyaNeural', name: 'Dariya', gender: 'Female', description: 'RU, ayol, yosh' },
  ],
  es: [
    { id: 'es-ES-ElviraNeural', name: 'Elvira', gender: 'Female', description: 'ES, ayol' },
    { id: 'es-ES-AlvaroNeural', name: 'Alvaro', gender: 'Male', description: 'ES, erkak' },
    { id: 'es-MX-DaliaNeural', name: 'Dalia', gender: 'Female', description: 'MX, ayol' },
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
  language: z.enum(['en', 'ru', 'es']).optional().default('en'),
  rate: z.string().optional(),
  volume: z.string().optional(),
  pitch: z.string().optional(),
});

export const DemoGenerationSchema = z.object({
  voice: z.string().min(1),
  language: z.enum(['en', 'ru', 'es']).optional(),
  text: z.string().max(10000).optional(),
});

export const DEMO_TEXTS: Record<SupportedLanguage, string> = {
  en: 'Hello, this is a sample of my voice for your YouTube videos. I can narrate your content with natural intonation.',
  ru: 'Здравствуйте, это пример моего голоса для ваших YouTube видео. Я могу озвучить ваш контент с естественной интонацией.',
  es: 'Hola, esta es una muestra de mi voz para tus videos de YouTube. Puedo narrar tu contenido con entonación natural.',
};

export type AudioGenerationInput = z.infer<typeof AudioGenerationSchema>;
export type DemoGenerationInput = z.infer<typeof DemoGenerationSchema>;
