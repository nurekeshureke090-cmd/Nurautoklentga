import { settingsService } from '../settings/settings.service.js';

/**
 * Bepul matn zaxirasi (Pollinations) o'chirilmaganmi?
 *
 * Gemini ham, Groq ham bo'lmasa `GeminiClient.generate()` shu zaxiraga tushadi
 * (`pollinationsText`), shuning uchun "AI yo'q" degan qarorni faqat shu ham
 * yopiq bo'lganda berish mumkin. Ilgari controller'lar to'g'ridan-to'g'ri
 * `process.env.GEMINI_API_KEY` ni tekshirardi va bepul zaxirani chetlab o'tardi —
 * natijada kalitsiz foydalanuvchi "AI kaliti yo'q" xatosini ko'rardi.
 */
export function freeTextFallbackEnabled(): boolean {
  return process.env.FREE_TEXT_FALLBACK !== 'false';
}

/**
 * Matn (LLM) uchun AI umuman ishlaydimi: foydalanuvchi kaliti → GEMINI_API_KEY →
 * GROQ_API_KEY → FREE_AI_URL → bepul Pollinations zaxirasi.
 *
 * Groq bepul va Gemini kvotasi tugaganda ham ishlaydi, shuning uchun u ham
 * "AI mavjud" hisoblanadi (GeminiClient o'zi avtomatik Groq'ga tushadi).
 */
export function hasTextAiKey(userId?: string | null): boolean {
  if (userId) {
    const userKey = settingsService.resolveSecret(userId, 'geminiKey');
    if (userKey && userKey.trim()) return true;
  }
  if ((process.env.GEMINI_API_KEY ?? '').trim() || (process.env.GROQ_API_KEY ?? '').trim()) return true;
  if ((process.env.FREE_AI_URL ?? '').trim()) return true;
  return freeTextFallbackEnabled();
}

/** Rasm generatsiyasi faqat Gemini bilan ishlaydi */
export function hasImageAiKey(userId?: string | null): boolean {
  if (userId) {
    const userKey = settingsService.resolveSecret(userId, 'geminiKey');
    if (userKey && userKey.trim()) return true;
  }
  return Boolean((process.env.GEMINI_API_KEY ?? '').trim());
}

/**
 * Matn (LLM) uchun ishlatiladigan kalit: foydalanuvchi kaliti → GEMINI_API_KEY → GROQ_API_KEY.
 * `GeminiClient` kalitni oladi; Gemini ishlamasa Groq'ga avtomatik o'tadi.
 */
export function resolveTextAiKey(userId?: string | null): string {
  if (userId) {
    const userKey = settingsService.resolveSecret(userId, 'geminiKey');
    if (userKey && userKey.trim()) return userKey.trim();
  }
  return (
    (process.env.GEMINI_API_KEY ?? '').trim() || (process.env.GROQ_API_KEY ?? '').trim()
  );
}

