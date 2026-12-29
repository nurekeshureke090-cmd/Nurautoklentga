import type { Script } from '@/types';

/** Mechanical detection of obvious boilerplate only, not historical fact-checking. */
export function historyNarrationIssues(text: string): string[] {
  const sentences = text.split(/(?<=[.!?。！？])\s+|\n+/u)
    .map(s => (s.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' '))
    .filter(s => s.split(' ').length >= 8);
  const seen = new Map<string, number>();
  for (const sentence of sentences) seen.set(sentence, (seen.get(sentence) ?? 0) + 1);
  const repeated = [...seen.values()].reduce((n, count) => n + Math.max(0, count - 1), 0);
  const issues: string[] = [];
  if ([...seen.values()].some(count => count >= 3) || (sentences.length >= 6 && repeated / sentences.length > 0.2)) {
    issues.push('Ssenariyda bir xil uzun jumlalar takrorlangan. Mazmunli, mavzuga mos matn yozing.');
  }
  if (/the details of this moment reveal a deeper truth about human nature and the choices we make when facing the unknown/i.test(text)) {
    issues.push('Ssenariyda umumiy zaxira shabloni topildi. Tarixiy voqea haqida aniq matn kerak.');
  }
  return issues;
}

/** User-reviewed plain paragraphs become narration parts without AI rewriting. */
export function historyScriptFromNarration(title: string, input: string, wpm = 145): Script {
  const text = input.trim();
  if (!title.trim() || text.length > 40_000) throw new Error('Sarlavha yoki ssenariy uzunligi yaroqsiz.');
  const issues = historyNarrationIssues(text);
  if (issues.length) throw new Error(issues.join(' '));
  const paragraphs = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 60) throw new Error('Kamida 60 so‘zli mazmunli ssenariy kiriting.');
  if (paragraphs.length > 30 || paragraphs.some(p => p.length > 10_000)) throw new Error('30 tagacha qisqa paragraf kiriting (har biri 10000 belgidan kam).');
  let seconds = 0;
  const fmt = (time: number) => Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
  const structure = paragraphs.map((audio, i) => {
    const durationSeconds = Math.max(1, Math.round(audio.split(/\s+/).filter(Boolean).length * 60 / wpm));
    const timecode = fmt(seconds) + ' - ' + fmt(seconds + durationSeconds);
    seconds += durationSeconds;
    return { part: i+1, type: i === 0 ? 'intro' : i === paragraphs.length - 1 ? 'conclusion' : 'story_' + i, content: audio, audio, visual: '', tone: 'historical documentary', durationSeconds, timecode };
  });
  return { title: title.trim(), hook: structure[0]!.audio, structure, metadata: {
    totalDuration: fmt(seconds) + ' (taxminiy)', wordCount: words, estimatedWordsPerMinute: wpm, tone: 'historical documentary', difficulty: 'Medium', productionTips: ['Verify historical claims, names, dates and visual licenses before publication.'],
  } };
}
