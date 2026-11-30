/**
 * YouTube resumable upload sessiya URL'i bilan ishlash.
 *
 * Sessiya URL Google'ning upload domenida (`googleapis.com`) ochiladi va
 * brauzer uni PUT qiladi (CORS ruxsat etilgan) — videoning o'zi
 * brauzerdan to'g'ridan-to'g'ri Google serverlariga yuklanadi.
 * Shu tufayli:
 *  - videodan ikki marta o'tmaydi (brauzer→backend→YouTube o'rniga brauzer→Google),
 *  - Cloudflare 100s proxy timeoutiga tushmaydi,
 *  - real progress ko'rsatiladi va uzilgan joydan davom etish mumkin.
 */

/** SSRF himoyasi: URL haqiqatan Google upload sessiya manzili ekanligini tekshirish */
export function isYouTubeSessionUrl(raw: string): boolean {
  return /^https:\/\/www\.googleapis\.com\/upload\/youtube\//.test(raw);
}
