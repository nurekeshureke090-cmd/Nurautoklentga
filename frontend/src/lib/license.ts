// Litsenziya kaliti tizimi — offline imzolangan kalitlar.
// Format: NURAUTO-<PLAN>-<YYMM>-<SIG1>-<SIG2>
//   PLAN: START | PRO | STUDIO
//   YYMM: amal qilish muddati (masalan 2812 = 2028 yil dekabr)
//   SIG : kalitning imzosi (SALT bilan hisoblanadi, qo'lda o'zgartirib bo'lmaydi)
//
// Kalitni sotuvchi `scripts/gen-license.mjs` bilan yaratadi.

export type LicensePlan = 'START' | 'PRO' | 'STUDIO';

const SALT = 'NURAUTO-2026-KEY-V1';

export const PLAN_LABELS: Record<LicensePlan, string> = {
  START: 'Start',
  PRO: 'Pro',
  STUDIO: 'Studio',
};

export const PLAN_SERVICES: Record<LicensePlan, Array<'openrouter' | 'googleFlow' | 'unlimitedVeo' | 'nurVoice'>> = {
  START: ['openrouter'],
  PRO: ['openrouter', 'googleFlow', 'unlimitedVeo'],
  STUDIO: ['openrouter', 'googleFlow', 'unlimitedVeo', 'nurVoice'],
};

function fnv(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** payload → 8 belgili imzo */
export function licenseSignature(payload: string): string {
  const a = fnv(`${payload}#${SALT}`, 0x811c9dc5);
  const b = fnv(`${SALT}#${payload}#k`, 0x9e3779b9);
  const raw = a.toString(36) + b.toString(36);
  const upper = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (upper + 'ZZZZZZZZ').slice(0, 8);
}

function nowYYMM(): number {
  const d = new Date();
  return (d.getFullYear() % 100) * 100 + (d.getMonth() + 1);
}

export interface LicenseInfo {
  valid: boolean;
  plan: LicensePlan | null;
  expiry: string | null; // YYMM
  reason?: string;
}

/** Kalitni tekshirish: format + imzo + muddat */
export function parseLicenseKey(raw: string): LicenseInfo {
  const key = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!key) return { valid: false, plan: null, expiry: null, reason: 'Kalit kiritilmagan' };

  const parts = key.split('-');
  if (parts.length !== 5) return { valid: false, plan: null, expiry: null, reason: "Format xato: NURAUTO-PRO-2812-XXXX-XXXX" };
  const [prefix = '', planRaw = '', expRaw = '', g1 = '', g2 = ''] = parts as [string, string, string, string, string];
  if (prefix !== 'NURAUTO') return { valid: false, plan: null, expiry: null, reason: 'Kalit NURAUTO bilan boshlanishi kerak' };
  if (!['START', 'PRO', 'STUDIO'].includes(planRaw)) return { valid: false, plan: null, expiry: null, reason: 'Tarif noma\'lum (START/PRO/STUDIO)' };
  if (!/^\d{4}$/.test(expRaw)) return { valid: false, plan: null, expiry: null, reason: 'Muddat formati YYMM bo\'lishi kerak' };

  const expected = licenseSignature(`${prefix}-${planRaw}-${expRaw}`);
  const provided = `${g1}${g2}`;
  if (expected !== provided) return { valid: false, plan: null, expiry: null, reason: 'Kalit imzosi noto\'g\'ri' };

  const plan = planRaw as LicensePlan;
  const expiry = expRaw;
  const yymm = Number(expRaw);
  if (yymm < nowYYMM()) return { valid: false, plan, expiry, reason: `Kalit muddati tugagan (${expRaw.slice(0, 2)}.${expRaw.slice(2)})` };

  return { valid: true, plan, expiry };
}

/** Kalit qurish (sotuvchi/generator uchun) */
export function buildLicenseKey(plan: LicensePlan, expiryYYMM: string): string {
  const exp = expiryYYMM.replace(/[^0-9]/g, '').slice(0, 4);
  const sig = licenseSignature(`NURAUTO-${plan}-${exp}`);
  return `NURAUTO-${plan}-${exp}-${sig.slice(0, 4)}-${sig.slice(4, 8)}`;
}

/** Muddatgacha qolgan kunlar (taxminiy) */
export function daysLeft(expiryYYMM: string | null): number {
  if (!expiryYYMM) return 0;
  const yy = Number(expiryYYMM.slice(0, 2));
  const mm = Number(expiryYYMM.slice(2, 4));
  // oy oxirigacha deb hisoblaymiz
  const end = new Date(2000 + yy, mm, 1).getTime();
  return Math.max(0, Math.ceil((end - Date.now()) / 86_400_000));
}
