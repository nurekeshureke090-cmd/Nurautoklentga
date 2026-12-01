/**
 * Mehmon rejimi qachon yoqilgan.
 *
 * Ikki holat:
 *   1. GUEST_MODE=true — ochiq yoqilgan
 *   2. Google OAuth sozlanmagan — u holda kirishning boshqa yo'li yo'q,
 *      shuning uchun mehmon rejimi o'zi yoqiladi
 *
 * Ikkinchisi muhim: Google kalitlarisiz deploy qilinganda, GUEST_MODE
 * qo'yish unutilsa, foydalanuvchi ishlamaydigan Google tugmasiga qarab
 * qolardi va ilovaga umuman kira olmasdi.
 *
 * Ochiq o'chirish uchun GUEST_MODE=false.
 */
export function isGuestModeEnabled(): boolean {
  const flag = (process.env.GUEST_MODE ?? '').trim().toLowerCase();

  if (flag === 'true') return true;
  if (flag === 'false') return false;

  // Sozlanmagan — Google bor-yo'qligiga qarab hal qilamiz
  const googleConfigured = Boolean(
    (process.env.GOOGLE_CLIENT_ID ?? '').trim() && (process.env.GOOGLE_CLIENT_SECRET ?? '').trim(),
  );

  return !googleConfigured;
}

/** Google orqali kirish mumkinmi */
export function isGoogleLoginEnabled(): boolean {
  return Boolean(
    (process.env.GOOGLE_CLIENT_ID ?? '').trim() && (process.env.GOOGLE_CLIENT_SECRET ?? '').trim(),
  );
}
