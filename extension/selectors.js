/**
 * flow.google.com DOM selektorlari (v1.1.0).
 *
 * Rus, Ingliz, O'zbek va Ispan interfeys tillarini qo'llab-quvvatlaydi,
 * hamda bosh sahifadagi "+ Новый проект" / "+ New project" tugmasini
 * avtomatik topib bosadi.
 */

/**
 * Flow sozlamalari — kengaytma generatsiyadan oldin shularni qo'yadi.
 *
 * modelMatch: model nomi matn bo'yicha qidiriladi (obfuscated class
 * nomlaridan ancha barqaror). Birinchi mos kelgani tanlanadi, shuning
 * uchun "lite" avvalroq turadi — u kredit yemaydi.
 */
const FLOW_CONFIG = {
  modelMatch: ['nano banana lite', 'nano banana'],
  outputsPerPrompt: 20,
  /** Bir to'plamda nechta rasm so'raladi */
  batchSize: 20,
  /** Limit tugaganda Flow shu songa tushishi taklif qilinadi */
  fallbackBatchSize: 8,
};

/**
 * Flow tasdiq so'raganda ishlatiladigan iboralar.
 *
 * Limit tugaganda Flow o'zi "8 tadan davom etaymi?" deb so'raydi va
 * "ha" deyish kifoya. Shuni tanimasa kengaytma ko'r-ko'rona "continue"
 * yuborib, savolga javob bermay qolardi.
 */
const QUESTION_PHRASES = [
  'continue with',
  'shall i continue',
  'should i continue',
  'would you like me to continue',
  'do you want me to continue',
  'let me know if',
  'confirm',
  'proceed with',
  'smaller batch',
  'reduced batch',
  'davom etay',
  'davom ettiray',
  'продолжить',
  'продолжать',
];

/** Tasdiq javobi */
const AFFIRMATIVE_REPLY = 'yes, continue';

const FLOW_SELECTORS = {
  /** Bosh sahifadagi "+ Новый проект" / "+ New project" tugmasi */
  newProjectButton: [
    'button[aria-label*="новый проект" i]',
    'button[aria-label*="создать проект" i]',
    'button[aria-label*="new project" i]',
    'button[aria-label*="create project" i]',
    'button[aria-label*="nuevo proyecto" i]',
    'a[aria-label*="новый проект" i]',
    'a[aria-label*="new project" i]',
    '[role="button"][aria-label*="новый проект" i]',
    '[role="button"][aria-label*="new project" i]',
  ],

  /** Prompt kiritiladigan joy */
  promptInput: [
    'textarea[placeholder*="Что вы хотите" i]',
    'textarea[placeholder*="хотите создать" i]',
    'textarea[placeholder*="prompt" i]',
    'textarea[aria-label*="prompt" i]',
    'textarea[placeholder*="Generate" i]',
    'textarea[placeholder*="describe" i]',
    'textarea[placeholder*="введите" i]',
    'textarea[placeholder*="опишите" i]',
    'textarea[placeholder*="созда" i]',
    'textarea[placeholder*="запрос" i]',
    'textarea[aria-label*="введите" i]',
    'textarea[aria-label*="опишите" i]',
    'textarea[aria-label*="запрос" i]',
    'div[contenteditable="true"][aria-label*="prompt" i]',
    'div[contenteditable="true"][aria-label*="введите" i]',
    'div[contenteditable="true"][aria-label*="опишите" i]',
    'div[contenteditable="true"][role="textbox"]',
    '[role="textbox"][contenteditable="true"]',
    'textarea',
  ],

  /** Generatsiyani boshlash tugmasi */
  submitButton: [
    'button[aria-label*="generate" i]:not([disabled])',
    'button[aria-label*="create" i]:not([disabled])',
    'button[aria-label*="submit" i]:not([disabled])',
    'button[aria-label*="send" i]:not([disabled])',
    'button[aria-label*="создать" i]:not([disabled])',
    'button[aria-label*="сгенерировать" i]:not([disabled])',
    'button[aria-label*="отправить" i]:not([disabled])',
    'button[aria-label*="generar" i]:not([disabled])',
    'button[type="submit"]:not([disabled])',
  ],

  /** Natija media elementlari (yangi paydo bo'lganini kuzatamiz) */
  resultMedia: [
    'video[src]',
    'video source[src]',
    'img[src^="blob:"]',
    'img[src^="https://lh3.googleusercontent.com"]',
    'img[src^="https://storage.googleapis.com"]',
    'img[alt*="generated" i]',
    'img[alt*="сгенерир" i]',
  ],

  /** "Yuklanmoqda" indikatorlari — tugaganini bilish uchun */
  loadingIndicator: [
    '[role="progressbar"]',
    '[aria-busy="true"]',
    '.loading',
    '[class*="spinner" i]',
  ],

  /**
   * Generatsiya sozlamalari tugmasi (model va chiqish soni shu yerda).
   * Flow'da bu odatda prompt maydoni yonidagi sozlama/tishli tugma.
   */
  settingsButton: [
    'button[aria-label*="setting" i]',
    'button[aria-label*="option" i]',
    'button[aria-label*="model" i]',
    'button[aria-label*="sozlama" i]',
    '[role="button"][aria-haspopup="true"]',
  ],

  /** Model tanlash ro'yxati ochilgandan keyingi variantlar */
  menuOption: [
    '[role="option"]',
    '[role="menuitem"]',
    '[role="menuitemradio"]',
    'li[tabindex]',
    'button[role="radio"]',
  ],

  /** Chiqish soni (nechta rasm) boshqaruvi */
  outputsControl: [
    'input[type="number"]',
    '[role="spinbutton"]',
    'select',
    '[role="combobox"]',
  ],

  /** Model / rejim tanlash (image vs video) */
  modeSelector: [
    'button[aria-label*="model" i]',
    'button[aria-label*="mode" i]',
    'button[aria-label*="режим" i]',
    '[role="combobox"][aria-label*="model" i]',
  ],
};

/** "+ Новый проект" / "+ New project" tugmasini matni orqali qidirish uchun iboralar */
const NEW_PROJECT_PHRASES = [
  'новый проект',
  'создать проект',
  'new project',
  'create project',
  'start project',
  'nuevo proyecto',
  'crear proyecto',
  'yangi loyiha',
];

/** Submit / Generate tugmasini matni yoki ikonka nomi orqali topish uchun iboralar */
const SUBMIT_BUTTON_PHRASES = [
  'generate',
  'create',
  'создать',
  'сгенерировать',
  'отправить',
  'arrow_upward',
  'arrow_forward',
  'send',
  'auto_awesome',
  'spark',
];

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
  'недостаточно кредитов',
  'лимит исчерпан',
  'попробуйте позже',
  'kreditlar tugadi',
];

/** Generatsiya xato bo'lganini bildiruvchi matnlar */
const FAILURE_PHRASES = [
  'something went wrong',
  'failed to generate',
  'could not generate',
  'generation failed',
  'an error occurred',
  'что-то пошло не так',
  'не удалось создать',
  'ошибка генерации',
  'blocked',
  'violates',
];

if (typeof self !== 'undefined') {
  // flow-agent.js shu nom ostidan o'qiydi — alohida qiymatlar emas,
  // bitta obyekt. Ilgari faqat alohida qiymatlar berilgani uchun agent
  // yuklanishdayoq yiqilardi.
  self.__nurautoFlow = {
    FLOW_SELECTORS,
    FLOW_CONFIG,
    QUESTION_PHRASES,
    AFFIRMATIVE_REPLY,
    NEW_PROJECT_PHRASES,
    SUBMIT_BUTTON_PHRASES,
    RATE_LIMIT_PHRASES,
    FAILURE_PHRASES,
  };

  // Orqaga moslik
  self.FLOW_SELECTORS = FLOW_SELECTORS;
  self.FLOW_CONFIG = FLOW_CONFIG;
  self.QUESTION_PHRASES = QUESTION_PHRASES;
  self.AFFIRMATIVE_REPLY = AFFIRMATIVE_REPLY;
  self.NEW_PROJECT_PHRASES = NEW_PROJECT_PHRASES;
  self.SUBMIT_BUTTON_PHRASES = SUBMIT_BUTTON_PHRASES;
  self.RATE_LIMIT_PHRASES = RATE_LIMIT_PHRASES;
  self.FAILURE_PHRASES = FAILURE_PHRASES;
}
