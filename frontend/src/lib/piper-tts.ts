import type { Script, VoiceSettings, VoiceoverPart, VoiceoverResponse } from '@/types';
import { narrationOf } from './synchronized-timeline';

// Model card: public-domain LibriVox recordings, trained from scratch.
// https://huggingface.co/diffusionstudio/piper-voices/blob/main/en/en_US/norman/medium/MODEL_CARD
export const PIPER_VOICE = 'en_US-norman-medium';
export const PIPER_ENGINE = 'piper-web-norman';
type Synthesize = (text: string) => Promise<Blob>;
type Options = { signal?: AbortSignal; resumeParts?: VoiceoverPart[]; onPart?: (part: VoiceoverPart) => void | Promise<void>; onProgress?: (done: number, total: number) => void; onStatus?: (message: string) => void; synthesize?: Synthesize };
function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Ovozni saqlab bo‘lmadi.'));
    reader.onerror = () => reject(reader.error ?? new Error('Ovozni saqlab bo‘lmadi.'));
    reader.readAsDataURL(blob);
  });
}
let reloadRequired = false;
async function bounded<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => {
      timer = setTimeout(() => { reloadRequired = true; reject(new Error('Piper javob bermadi. Internet va xotirani tekshirib, sahifani yangilang; saqlangan qismlar qoladi.')); }, milliseconds);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}
async function browserSynthesizer(onStatus?: Options['onStatus']): Promise<Synthesize> {
  if (reloadRequired) throw new Error('Davom etish uchun sahifani yangilang; saqlangan qismlar qoladi.');
  if (typeof window === 'undefined' || !window.isSecureContext || !navigator.storage?.getDirectory) throw new Error('Piper uchun HTTPS va brauzerning mahalliy xotirasi kerak. Chrome yoki Edge brauzerining oddiy oynasini ishlating.');
  const { TtsSession } = await import('@mintplex-labs/piper-tts-web');
  onStatus?.('Piper modeli yuklanmoqda: birinchi safar taxminan 63 MB va qo‘shimcha dastur fayllari kerak.');
  const session = await bounded(TtsSession.create({ voiceId: PIPER_VOICE, progress: ({ url, loaded, total }) => {
    if (!url.startsWith('tts:')) onStatus?.(`Piper modeli yuklanmoqda: ${total ? `${Math.round(loaded / total * 100)}%` : `${Math.round(loaded / 1048576)} MB`}`);
  } }), 10 * 60_000);
  return text => bounded(session.predict(text), 5 * 60_000);
}
/** A short, unsaved sample to let users check voice and device compatibility first. */
export async function generatePiperSample(onStatus?: Options['onStatus']): Promise<string> {
  const synthesize = await browserSynthesizer(onStatus);
  onStatus?.('Piper ovoz namunasi yaratilmoqda…');
  const blob = await synthesize('Every story begins with a question. Tonight, we look beyond the familiar and discover what happened next.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length <= 44 || String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF' || String.fromCharCode(...bytes.slice(8, 12)) !== 'WAVE') throw new Error('Ovoz namunasi olinmadi.');
  return dataUrl(new Blob([bytes], { type: 'audio/wav' }));
}
/** Each completed WAV is saved before continuing. Existing audio is never replaced across engines. */
export async function generatePiperVoiceover(script: Script, settings: VoiceSettings, options: Options = {}): Promise<VoiceoverResponse> {
  if (settings.voice !== PIPER_VOICE || settings.language !== 'en') throw new Error('Piper Norman faqat inglizcha ovoz uchun.');
  const eligible = script.structure.filter(p => narrationOf(p));
  if (!eligible.length) throw new Error('O‘qiladigan ssenariy matni topilmadi.');
  const saved = options.resumeParts ?? [];
  if (saved.some(p => p.engine !== PIPER_ENGINE || p.voice !== PIPER_VOICE || p.language !== 'en' || !p.audioUrl || !eligible.some(item => item.part === p.part && narrationOf(item) === p.text))) throw new Error('Mavjud ovoz boshqa usulda yoki boshqa matndan yaratilgan. Eski ovozni saqlash uchun «Ovozni yangi ishda boshidan yaratish»ni tanlang.');
  if (new Set(saved.map(p => p.part)).size !== saved.length) throw new Error('Saqlangan ovoz qismlari takrorlangan. Yangi ish yarating; eski ish saqlanadi.');
  const parts = new Map(saved.map(p => [p.part, p]));
  options.onProgress?.(parts.size, eligible.length);
  let synthesize = options.synthesize;
  for (const item of eligible) {
    if (options.signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    if (parts.has(item.part)) continue;
    synthesize ??= await browserSynthesizer(options.onStatus);
    if (options.signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    options.onStatus?.(`Piper ovoz yaratmoqda: ${item.part}-qism. Brauzer oynasini ochiq qoldiring.`);
    const text = narrationOf(item);
    const blob = await synthesize(text);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.length <= 44 || String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF' || String.fromCharCode(...bytes.slice(8, 12)) !== 'WAVE') throw new Error(`${item.part}-qism uchun WAV ovoz olinmadi. Oldingi qismlar saqlangan.`);
    const part: VoiceoverPart = { part: item.part, text, voice: PIPER_VOICE, language: 'en', audioPath: `piper-${item.part}.wav`, audioUrl: await dataUrl(new Blob([bytes], { type: 'audio/wav' })), format: 'wav', size: bytes.length, chunks: 1, engine: PIPER_ENGINE };
    await options.onPart?.(part);
    parts.set(item.part, part);
    options.onProgress?.(parts.size, eligible.length);
    if (options.signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  }
  if (options.signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  const ordered = eligible.map(p => parts.get(p.part)!);
  return { parts: ordered, totalParts: ordered.length, totalSize: ordered.reduce((n, p) => n + p.size, 0), language: 'en', generatedAt: new Date().toISOString() };
}
