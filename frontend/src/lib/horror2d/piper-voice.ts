'use client';
import type { Script } from '@/types';
import { generatePiperVoiceover, PIPER_VOICE } from '@/lib/piper-tts';
import { scriptForVoice } from './ai';
import { concatAudioToWav, splitIntoChunks } from './audio';
import { loadPiperChunks, savePiperChunk } from './piper-store';

/** Saved chunks match both project and exact narration; no AI Studio call. */
export async function generateHorrorPiperVoice(projectId: string, script: string, signal: AbortSignal, progress: (message: string) => void, synthesize?: (text: string) => Promise<Blob>) {
  const text = scriptForVoice(script);
  const chunks = splitIntoChunks(text, 500);
  if (!chunks.length) throw new Error('Avval ssenariy yarating.');
  if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  const resume = await loadPiperChunks(projectId, text);
  const sections = { structure: chunks.map((audio, index) => ({ part: index + 1, audio })) } as Script;
  const voice = await generatePiperVoiceover(sections, { language:'en', voice:PIPER_VOICE, rate:0, pitch:0, volume:0 }, {
    signal, resumeParts: resume, synthesize,
    onPart: part => savePiperChunk(projectId, text, part),
    onProgress: (done, total) => progress(`Piper ovozi: ${done}/${total} qism saqlandi.`),
    onStatus: progress,
  });
  if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  progress('Piper ovoz bo‘laklari birlashtirilmoqda…');
  const buffers: Uint8Array[] = [];
  for (const part of voice.parts) {
    if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    if (!part.audioUrl?.startsWith('data:audio/wav;base64,')) throw new Error('Saqlangan Piper ovoz bo‘lagi noto‘g‘ri.');
    const response = await fetch(part.audioUrl, {signal});
    if (!response.ok) throw new Error('Saqlangan Piper ovoz bo‘lagi ochilmadi.');
    buffers.push(new Uint8Array(await response.arrayBuffer()));
  }
  const wav = await concatAudioToWav(buffers);
  if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  return wav;
}
