import type { Script, ScriptPart } from '@/types';
import { researchNicheId } from './research-niche';

export interface ScriptSection {
  index: number;
  count: number;
  totalMinutes: number;
  targetWords: number;
  previousNarration: string;
}

/** Split long requests into bounded calls suitable for serverless timeouts. */
export function scriptSectionPlan(minutes: number | undefined, niche: string): Array<{ minutes: number; targetWords: number }> {
  if (!minutes || minutes <= 4) return [];
  if (!Number.isFinite(minutes) || minutes > 20 || minutes < 1) throw new Error('Davomiylik 1–20 daqiqa bo‘lishi kerak.');
  const count = Math.ceil(minutes / 4);
  const rate = researchNicheId(niche) === 'vault_verse' ? 120 : 156;
  return Array.from({ length: count }, () => ({ minutes: minutes / count, targetWords: Math.round(minutes * rate / count) }));
}

export function previousScriptNarration(scripts: Script[]): string {
  return scripts.flatMap(s => s.structure.map(p => p.audio)).join('\n\n').slice(-16000);
}

/** Merge all returned spoken words in order, never silently truncating a chapter. */
export function combineScriptSections(title: string, scripts: Script[], wpm: number): Script {
  if (!scripts.length) throw new Error('Ssenariy qismlari topilmadi.');
  const input = scripts.flatMap(s => s.structure.filter(p => p.audio?.trim()));
  if (!input.length) throw new Error('Ssenariy matni topilmadi.');
  const groupSize = Math.ceil(input.length / 30);
  const groups: ScriptPart[] = [];
  let buffer: ScriptPart[] = [];
  let length = 0;
  const flush = () => {
    if (!buffer.length) return;
    const first = buffer[0]!;
    groups.push({ ...first, audio: buffer.map(p => p.audio.trim()).join('\n\n') });
    buffer = []; length = 0;
  };
  for (const part of input) {
    const text = part.audio.trim();
    if (text.length > 10000) throw new Error('Ssenariy qismi juda uzun. Matn kesilmasligi uchun yaratish to‘xtatildi.');
    if (buffer.length >= groupSize || (buffer.length && length + text.length + 2 > 10000)) flush();
    buffer.push(part); length += text.length + 2;
  }
  flush();
  if (groups.length > 30) throw new Error('Ssenariy qismlari juda ko‘p. Matn kesilmasligi uchun yaratish to‘xtatildi.');
  let seconds = 0, wordCount = 0;
  const format = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const structure = groups.map((p, i) => {
    const words = p.audio.split(/\s+/).filter(Boolean).length;
    const durationSeconds = Math.max(1, Math.round(words * 60 / wpm));
    const timecode = `${format(seconds)} - ${format(seconds + durationSeconds)}`;
    seconds += durationSeconds; wordCount += words;
    return { ...p, part: i + 1, timecode, durationSeconds };
  });
  return {
    ...scripts[0]!, title, structure,
    factCheck: [...new Set(scripts.flatMap(s => s.factCheck ?? []))].slice(0, 40),
    metadata: { ...scripts[0]!.metadata, wordCount, estimatedWordsPerMinute: wpm, totalDuration: `${format(seconds)} (taxminiy)` },
  };
}

/** Conservative mechanical checks only; they cannot verify facts or semantic repetition. */
export function narrationQualityIssues(narration: string, prior = ''): string[] {
  const issues: string[] = [];
  if (/\b(?:in 2d terms|(?:the |an? )?animation (?:zooms|shows|depicts)|(?:in|with) (?:a |an? )?(?:calm |slow |2d )?(?:corporate )?(?:process )?animation|imagine a diagram|(?:camera|scene) (?:zooms|cuts|pans))\b/i.test(narration)) {
    issues.push('Ovoz matniga animatsiya yoki kadr ko‘rsatmasi aralashgan.');
  }
  if (/\b(?:the (?:provided|supplied) (?:excerpts?|material|sources?|evidence)|(?:based on|in) (?:the )?(?:provided|supplied) (?:excerpts?|material|sources?|evidence)|you(?:'|’)ve supplied|the evidence you(?:'|’)ve supplied)\b/i.test(narration)) {
    issues.push('Ovoz matni hikoya o‘rniga foydalanuvchiga manbalarni muhokama qilmoqda.');
  }
  const grams = (text: string) => {
    const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const out = new Set<string>();
    for (let i = 0; i + 8 <= words.length; i++) out.add(words.slice(i, i + 8).join(' '));
    return out;
  };
  const before = grams(prior), next = grams(narration);
  let overlap = 0;
  for (const phrase of next) if (before.has(phrase)) overlap++;
  if (overlap >= 4 && next.size >= 20 && overlap / next.size >= 0.2) issues.push('Ssenariy qismi oldingi matnni sezilarli takrorlayapti.');
  return issues;
}
