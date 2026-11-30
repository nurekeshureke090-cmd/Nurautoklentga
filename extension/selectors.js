/**
 * flow.google.com DOM selektorlari.
 *
 * MUHIM: Flow React ilovasi, class nomlari obfuscated va Google interfeysni
 * o'zgartirsa bu selektorlar ishlamay qoladi. Shuning uchun hammasi shu
 * yerda jamlangan — buzilsa faqat shu faylni yangilash kerak.
 *
 * Har bir maydon uchun bir nechta strategiya ketma-ket sinaladi.
 * Popup orqali foydalanuvchi o'zi ham override qila oladi
 * (chrome.storage.local → `selectorOverrides`).
 */

const FLOW_SELECTORS = {
  /** Prompt kiritiladigan joy */
  promptInput: [
    'textarea[placeholder*="prompt" i]',
    'textarea[aria-label*="prompt" i]',
    'textarea[placeholder*="Generate" i]',
    'textarea[placeholder*="describe" i]',
    'div[contenteditable="true"][aria-label*="prompt" i]',
    'div[contenteditable="true"][role="textbox"]',
    'textarea',
  ],

  /** Generatsiyani boshlash tugmasi */
  submitButton: [
    'button[aria-label*="generate" i]:not([disabled])',
    'button[aria-label*="create" i]:not([disabled])',
    'button[aria-label*="submit" i]:not([disabled])',
    'button[type="submit"]:not([disabled])',
    'button[aria-label*="send" i]:not([disabled])',
  ],

  /** Natija media elementlari (yangi paydo bo'lganini kuzatamiz) */
  resultMedia: [
    'video[src]',
    'video source[src]',
    'img[src^="blob:"]',
    'img[src^="https://lh3.googleusercontent.com"]',
    'img[alt*="generated" i]',
  ],

  /** "Yuklanmoqda" indikatorlari — tugaganini bilish uchun */
  loadingIndicator: [
    '[role="progressbar"]',
    '[aria-busy="true"]',
    '.loading',
    '[class*="spinner" i]',
  ],

  /** Model / rejim tanlash (image vs video) */
  modeSelector: [
    'button[aria-label*="model" i]',
    'button[aria-label*="mode" i]',
    '[role="combobox"][aria-label*="model" i]',
  ],
};

/** Kredit/limit tugaganini bildiruvchi matnlar (kichik harfda qidiriladi) */
const RATE_LIMIT_PHRASES = [
  'out of credits',
  'no credits',
  'insufficient credits',
  'credit limit',
  'quota exceeded',
  'rate limit',
  'too many requests',
  'limit reached',
  'try again later',
  'kreditlar tugadi',
];

/** Generatsiya xato bo'lganini bildiruvchi matnlar */
const FAILURE_PHRASES = [
  'something went wrong',
  'failed to generate',
  'could not generate',
  'generation failed',
  'an error occurred',
  'blocked',
  'violates',
];

if (typeof self !== 'undefined') {
  self.FLOW_SELECTORS = FLOW_SELECTORS;
  self.RATE_LIMIT_PHRASES = RATE_LIMIT_PHRASES;
  self.FAILURE_PHRASES = FAILURE_PHRASES;
}
