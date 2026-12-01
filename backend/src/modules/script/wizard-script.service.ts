/**
 * Uy vazifasi: loyiha ustasi (wizard) uchun ovoz matni.
 *
 * Wizard endi matnni brauzerda qolip bilan yozmaydi — server Gemini orqali
 * to'liq ssenariyni yozadi (muallif faqat ko'rib chiqadi/tahrirlaydi).
 * Kalit foydalanuvchining o'z sozlamalaridan olinadi (Sozlamalar → Ulanishlar).
 */
import { logger } from '../../utils/logger.js';
import type { GeminiClient } from '../ai/gemini.client.js';

export interface WizardScriptResult {
  title: string;
  hook: string;
  /** To'liq ovoz matni — so'zma-so'z o'qiladi */
  scriptText: string;
  /** Tuzilma: Hook → Akt 1 → Akt 2 → Akt 3 → Yakun */
  outline: Array<{ label: string; summary: string; approxSeconds: number }>;
  /** Kadrlar uchun vizual tavsiflar (har 6 sekundga bittasi taxminan) */
  visuals: string[];
  language: string;
  wordCount: number;
  estimatedMinutes: number;
  /** Foydalanuvchi kanali tahlilidan olingan tavsiyalar (agar bo'lsa) */
  channelNotes: string[];
}

const CHARS_PER_MINUTE = 840;

export async function generateWizardScript(
  gemini: GeminiClient,
  params: {
    topic: string;
    genre: string;
    durationMinutes: number;
    language: string;
    styles?: string[];
    format?: string;
    channelSummary?: string | null;
    bestTopics?: string[];
    mode?: 'analyze' | 'auto';
  },
): Promise<WizardScriptResult> {
  const targetWords = Math.max(120, Math.round(params.durationMinutes * 140));
  const targetChars = params.durationMinutes * CHARS_PER_MINUTE;

  const systemPrompt = `Siz YouTube hujjatli/hikoya kanallari uchun professional ssenariychisiz.
Javobni FAQAT JSON ko'rinishida qaytaring, boshqa matn yozmang. Til: ${params.language}.
Ssenariy ovozga (TTS) o'qiladi: faqat aytiladigan matn, sahna izohlari YO'Q, qavs ichida ko'rsatma YO'Q.
Raqamlar va sanalar so'z bilan yozilsin (masalan "1924" emas "ming to'qqiz yuz yigirma to'rtinchi yil" — uslubga mos ravishda).
Tuzilma: Hook (birinchi 15 sekund, savol yoki ziddiyat) → Akt 1 → Akt 2 → Akt 3 → Yakun (chaqiriq bilan).
Struktura:
{
  "title": "video sarlavhasi (qisqa, qiziqarli)",
  "hook": "birinchi 1-2 gap",
  "scriptText": "to'liq matn, ${targetChars} belgi atrofida, paragraflarga bo'lingan",
  "outline": [{ "label": "Hook", "summary": "nima bo'lyapti", "approxSeconds": 15 }],
  "visuals": ["kadr uchun ingliz tilida qisqa vizual tavsif (har 6 sekund uchun bittasi)"],
  "channelNotes": ["kanal tahlilidan kelib chiqadigan 1-3 tavsiya"]
}`;

  const userPrompt = `Mavzu: ${params.topic}
Janr: ${params.genre}
Davomiylik: ${params.durationMinutes} daqiqa (~${targetWords} so'z)
Format: ${params.format ?? '16:9'}
Vizual uslub: ${(params.styles ?? []).join(', ') || 'avtomatik'}
${params.channelSummary ? `\nFoydalanuvchi kanali tahlili: ${params.channelSummary}` : ''}
${params.bestTopics?.length ? `\nKanaldagi eng yaxshi mavzular: ${params.bestTopics.slice(0, 5).join('; ')}` : ''}
${params.mode === 'analyze' ? '\nUshbu video kanal tahliliga mos bo\'lsin: mavzular va uslub mos kelsin.' : ''}

Vazifa: ${params.durationMinutes} daqiqalik video uchun to'liq ovoz matnini yozing.`;

  const raw = await gemini.generateJSON<Partial<WizardScriptResult>>(systemPrompt, userPrompt, {
    temperature: 0.8,
    maxOutputTokens: 8192,
  });

  let scriptText = String(raw.scriptText ?? '').trim();
  if (!scriptText) {
    logger.warn('Wizard script: bo\u2018sh javob', { topic: params.topic });
    throw new Error('AI matn qaytarmadi — qayta urinib ko\u2018ring');
  }

  // Belgilangan davomiylikka moslash: juda uzun bo'lsa kesamiz (gap chegarasida)
  if (scriptText.length > targetChars * 1.25) {
    const cut = scriptText.slice(0, Math.round(targetChars * 1.15));
    const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    scriptText = lastStop > 200 ? cut.slice(0, lastStop + 1) : cut;
  }

  const wordCount = scriptText.split(/\s+/).filter(Boolean).length;
  const estimatedMinutes = Math.max(1, Math.round((scriptText.length / CHARS_PER_MINUTE) * 10) / 10);

  return {
    title: String(raw.title ?? params.topic).slice(0, 160),
    hook: String(raw.hook ?? scriptText.slice(0, 180)).slice(0, 400),
    scriptText,
    outline: Array.isArray(raw.outline)
      ? raw.outline.slice(0, 12).map((o) => ({
          label: String(o?.label ?? ''),
          summary: String(o?.summary ?? ''),
          approxSeconds: Math.max(0, Math.round(Number(o?.approxSeconds ?? 0) || 0)),
        }))
      : [],
    visuals: Array.isArray(raw.visuals) ? raw.visuals.map((v) => String(v)).slice(0, 400) : [],
    language: params.language,
    wordCount,
    estimatedMinutes,
    channelNotes: Array.isArray(raw.channelNotes) ? raw.channelNotes.map((n) => String(n)).slice(0, 5) : [],
  };
}
