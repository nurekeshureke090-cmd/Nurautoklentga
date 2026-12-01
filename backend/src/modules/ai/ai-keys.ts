import { settingsService } from '../settings/settings.service.js';

/**
 * Matn (LLM) uchun kalit bormi: foydalanuvchi kaliti → GEMINI_API_KEY → GROQ_API_KEY.
 *
 * Groq bepul va Gemini kvotasi tugaganda ham ishlaydi, shuning uchun u ham
 * "AI mavjud" hisoblanadi (GeminiClient o'zi avtomatik Groq'ga tushadi).
 */
export function hasTextAiKey(userId?: string | null): boolean {
  if (userId) {
    const userKey = settingsService.resolveSecret(userId, 'geminiKey');
    if (userKey && userKey.trim()) return true;
  }
  return Boolean(
    (process.env.GEMINI_API_KEY ?? '').trim() || (process.env.GROQ_API_KEY ?? '').trim(),
  );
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
