/**
 * SQLite zaxira qatlami.
 *
 * Ba'zi hosting muhitlarida (masalan Vercel serverless) `better-sqlite3` (native modul)
 * o'rnatilmaydi. Ilova baribir ishga tushishi kerak: bazaga bog'liq modullar (auth
 * sessiyalari, jobs, model sozlamalari) "jim" ishlamaydi, qolgan API (settings, youtube,
 * script, script/wizard, ai …) to'liq ishlaydi.
 *
 * `better-sqlite3` ixtiyoriy bog'liqlik (`optionalDependencies`) — mavjud bo'lsa ishlatiladi.
 */
import { logger } from '../utils/logger.js';
import { getDatabase as getRealDatabase } from './index.js';

type DatabaseHandle = ReturnType<typeof getRealDatabase>;

let warned = false;
let attempts = 0;

/**
 * Bazani "yumshoq" ochish. `better-sqlite3` native modul bo'lgani uchun uni dinamik
 * yuklaymiz: mavjud bo'lmasa (Vercel) modul umuman chaqirilmaydi va ilova ishlashda davom etadi.
 */
export function getDatabaseSafe(): DatabaseHandle | null {
  if (attempts > 0) return null;
  attempts += 1;
  try {
    return getRealDatabase();
  } catch (error) {
    if (!warned) {
      warned = true;
      logger.warn('SQLite mavjud emas — bazaga bog‘liq modullar o‘chiriladi', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return null;
  }
}
