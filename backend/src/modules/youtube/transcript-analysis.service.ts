/**
 * Transkript tahlili — video matnidan struktura, hook, ritm va takrorlanadigan
 * uslublarni ajratib beradi (vidIQ'ning "video analyzer" qismiga o'xshash).
 */
import { logger } from '../../utils/logger.js';
import type { GeminiClient } from '../ai/gemini.client.js';

export interface TranscriptAnalysisResult {
  summary: string;
  /** Hook — birinchi 15 sekund nima deyilgan */
  hook: { quote: string; type: string; verdict: string };
  /** Video tuzilishi (boblar) */
  structure: Array<{ atSec: number; label: string; note: string }>;
  /** Takrorlanadigan uslublar */
  patterns: string[];
  /** Zaif joylar */
  weakSpots: string[];
  /** Qayta ishlatsa bo'ladigan iboralar */
  reusablePhrases: string[];
  /** Nima uchun ishlagan bo'lishi mumkin (outlier tahlili) */
  whyItWorked: string[];
  /** Keyingi video uchun tavsiya */
  nextVideoIdea: { title: string; outline: string[] };
  stats: {
    words: number;
    minutes: number;
    wordsPerMinute: number;
    questions: number;
    numbers: number;
  };
}

function computeStats(text: string, durationSec: number) {
  const clean = text.replace(/\s+/g, ' ').trim();
  const words = clean ? clean.split(' ').length : 0;
  const minutes = Math.max(1, Math.round(durationSec / 60));
  return {
    words,
    minutes,
    wordsPerMinute: Math.round(words / minutes),
    questions: (clean.match(/\?/g) ?? []).length,
    numbers: (clean.match(/\d+/g) ?? []).length,
  };
}

export async function analyzeTranscript(
  gemini: GeminiClient,
  params: {
    title: string;
    text: string;
    durationSec: number;
    language?: string;
  },
): Promise<TranscriptAnalysisResult> {
  const text = params.text.trim();
  if (text.length < 80) {
    throw new Error('Transkript juda qisqa — tahlil uchun kamida bir necha gap kerak');
  }

  // Model uchun matnni cheklaymiz (xarajat va limit uchun)
  const clipped = text.length > 24_000 ? `${text.slice(0, 24_000)}…` : text;
  const stats = computeStats(text, params.durationSec);

  const systemPrompt = `Siz YouTube kontent analitigisiz. Video transkriptini tahlil qilib, FAQAT JSON qaytaring.
Javob o'zbek tilida. Struktura:
{
  "summary": "3-4 gap xulosa",
  "hook": { "quote": "birinchi 15 sekunddan iqtibos", "type": "savol|statistika|hikoya|va'da|ziddiyat", "verdict": "kuchli/o'rtacha/kuchsiz + sabab" },
  "structure": [{ "atSec": 0, "label": "Hook", "note": "nima bo'lyapti" }],
  "patterns": ["takrorlanadigan uslub"],
  "weakSpots": ["zaif joy"],
  "reusablePhrases": ["qayta ishlatsa bo'ladigan ibora"],
  "whyItWorked": ["nima uchun bu video ishlagan"],
  "nextVideoIdea": { "title": "yangi sarlavha", "outline": ["1-qadam", "2-qadam"] }
}`;

  const userPrompt = `Video sarlavhasi: ${params.title}
Davomiylik: ${stats.minutes} daqiqa (${params.durationSec}s)
So'zlar: ${stats.words}, daqiqasiga ${stats.wordsPerMinute} so'z, savollar: ${stats.questions}, raqamlar: ${stats.numbers}

TRANSKRIPT:
"""
${clipped}
"""

Vazifa: hook'ni aniqlang (birinchi 15 sekund), videoni 4-8 bobga bo'ling (atSec bilan), takrorlanadigan uslublar va zaif joylarni yozing, keyingi video uchun bitta aniq g'oya bering.`;

  const raw = await gemini.generateJSON<TranscriptAnalysisResult>(systemPrompt, userPrompt, {
    temperature: 0.5,
    maxOutputTokens: 4096,
  });

  const clampList = (v: unknown, max = 8) =>
    (Array.isArray(v) ? v : []).map((x) => String(x).slice(0, 400)).slice(0, max);

  return {
    summary: String(raw?.summary ?? '').slice(0, 1500),
    hook: {
      quote: String(raw?.hook?.quote ?? '').slice(0, 400),
      type: String(raw?.hook?.type ?? '').slice(0, 40),
      verdict: String(raw?.hook?.verdict ?? '').slice(0, 300),
    },
    structure: (Array.isArray(raw?.structure) ? raw.structure : [])
      .slice(0, 12)
      .map((s) => ({
        atSec: Math.max(0, Number(s?.atSec ?? 0)),
        label: String(s?.label ?? '').slice(0, 80),
        note: String(s?.note ?? '').slice(0, 300),
      })),
    patterns: clampList(raw?.patterns),
    weakSpots: clampList(raw?.weakSpots),
    reusablePhrases: clampList(raw?.reusablePhrases, 10),
    whyItWorked: clampList(raw?.whyItWorked),
    nextVideoIdea: {
      title: String(raw?.nextVideoIdea?.title ?? '').slice(0, 200),
      outline: clampList(raw?.nextVideoIdea?.outline, 8),
    },
    stats,
  };
}

export function logAnalysisFailure(videoTitle: string, err: unknown) {
  logger.warn('transcript analysis failed', { videoTitle, err: String(err) });
}
