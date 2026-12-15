// Port of the intent of helper.js lintScript: policy, cliché, bracket-tag and runtime checks (messages in Uzbek).
import type { HorrorLanguage } from './types';
import { CLICHES, WORDS_PER_MINUTE, scriptForVoice, countWords } from './ai';

export interface LintIssue { level: 'error' | 'warn'; message: string }
export interface LintResult { words: number; estSeconds: number; issues: LintIssue[] }

const POLICY_WORDS = [
  'gore', 'blood splatter', 'suicide', 'self-harm', 'self harm', 'selfharm', 'khudkushi', 'khudkhushi', 'aatmahatya', 'atmahatya',
  'आत्महत्या', 'खुदकुशी', 'खुदकशी', 'ўз жонига', 'o‘z joniga qasd', 'o\'z joniga qasd', 'intihor', 'child abuse', 'rape', 'balatkar', 'बलात्कार',
];

const BANNED_PREMISES: Array<[RegExp, string]> = [
  [/13th step|tera?hvi?n?\s+seedhi|तेरहवीं सीढ़ी|13-?chi zina/i, '13-zina'],
  [/5th roti|paanchvi?n?\s+roti|पाँचवीं रोटी|पांचवीं रोटी/i, '5-non'],
  [/third chair|teesri kursi|तीसरी कुर्सी/i, 'uchinchi stul'],
  [/3[:.]17\s*(am)?|3 baj ?kar 17|३:१७/i, '3:17 AM'],
  [/cursed doll|shapit gudiya|श्रापित गुड़िया/i, 'la‘natlangan qo‘g‘irchoq'],
  [/abandoned asylum|pagalkhana|पागलखाना/i, 'tashlandiq tibbiy shifoxona'],
  [/it was all a dream|sab ek sapna tha|सब एक सपना था|hammasi tush edi/i, '"hammasi tush edi" yakuni'],
];

/** Sentence splitter shared with the storyboard (keeps punctuation, ignores ellipsis pauses). */
export function splitSentences(text: string): string[] {
  return text.replace(/\.{2,}|…/g, '…')
    .split(/(?<=[.!?।॥])\s+|\n+/)
    .map(s => s.trim()).filter(s => /[\p{L}\p{N}]/u.test(s));
}

export function lintHorrorScript(script: string, minutes: number, language: HorrorLanguage): LintResult {
  const issues: LintIssue[] = [];
  const voice = scriptForVoice(script);
  const words = countWords(voice);
  const estSeconds = Math.round(words / WORDS_PER_MINUTE * 60);
  const lower = voice.toLowerCase();

  const tags = voice.match(/\[[^\]]*\]/g);
  if (tags) issues.push({ level: 'error', message: `Qavs ichidagi teglar topildi (${tags.slice(0, 3).join(' ')}). TTS ularni ovoz chiqarib o‘qib yuboradi, olib tashlang.` });

  const seen = new Set<string>();
  for (const c of [...CLICHES[language], ...CLICHES.hi, ...CLICHES.en, ...CLICHES.uz]) {
    if (seen.has(c.toLowerCase())) continue;
    seen.add(c.toLowerCase());
    if (lower.includes(c.toLowerCase())) issues.push({ level: 'error', message: `Eskirgan klishe: "${c}". Uni aniq, tanaga sezilarli tafsilot bilan almashtiring.` });
  }
  for (const [re, name] of BANNED_PREMISES) if (re.test(voice)) issues.push({ level: 'error', message: `Taqiqlangan takroriy syujet topildi: ${name}. Yangi, original syujet yozing.` });
  for (const w of POLICY_WORDS) {
    const re = /^[\x00-\x7f]+$/.test(w) ? new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i') : new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (re.test(voice)) issues.push({ level: 'error', message: `YouTube reklama siyosatiga zid so‘z: "${w}". Dahshatni psixologik va sirli qiling, zo‘ravonliksiz.` });
  }
  const long = splitSentences(voice).filter(s => s.split(/\s+/).length > 14);
  if (long.length) issues.push({ level: 'warn', message: `${long.length} ta gap 14 so‘zdan uzun (masalan: "${long[0]!.slice(0, 50)}..."). Qisqa, ovozli ritm uchun bo‘ling.` });

  const target = minutes * WORDS_PER_MINUTE;
  if (target > 0 && Math.abs(words - target) / target > 0.2) {
    issues.push({ level: 'warn', message: `Davomiylik mos emas: ${words} so‘z ≈ ${Math.round(estSeconds / 6) / 10} daqiqa, kerak ~${minutes} daqiqa (${Math.round(target)} so‘z).` });
  }
  return { words, estSeconds, issues };
}
