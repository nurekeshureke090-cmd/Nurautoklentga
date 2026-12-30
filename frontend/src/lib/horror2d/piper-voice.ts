'use client';
import type { Script } from '@/types';
import { generatePiperVoiceover, PIPER_VOICE } from '@/lib/piper-tts';
import { scriptForVoice } from './ai';
import { concatAudioToWav, splitIntoChunks } from './audio';
import { loadPiperChunks, savePiperChunk, type PiperPacing } from './piper-store';

/** Small complete-sentence groups give Piper natural punctuation and room for suspense pauses.
 * For unusually long sentences, split on whitespace rather than cutting words. */
export function suspenseChunks(text: string): string[] {
  const sentences = text.replace(/\r/g, '').split(/(?<=[.!?…])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  const out: string[] = [];
  for (const sentence of sentences) {
    let current = '';
    for (const word of sentence.split(/\s+/)) {
      if (current && current.length + word.length + 1 > 240) { out.push(current); current = ''; }
      current = current ? `${current} ${word}` : word;
    }
    if (current) out.push(current);
  }
  return out;
}

/** Saved chunks match both project, exact narration and pacing; no AI Studio call. */
export async function generateHorrorPiperVoice(projectId: string, script: string, signal: AbortSignal, progress: (message: string) => void, synthesize?: (text: string) => Promise<Blob>, pacing: PiperPacing = 'normal', save = true, targetSeconds?:number) {
  const text = scriptForVoice(script);
  let chunks = pacing === 'suspense' ? suspenseChunks(text) : splitIntoChunks(text, 180);
  if (!chunks.length) throw new Error('Avval ssenariy yarating.');
  if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  let storageFull=false;
  const isQuota=(e:unknown)=>e instanceof DOMException&&e.name==='QuotaExceededError';
  const resume = save ? await loadPiperChunks(projectId, text, pacing).catch(e=>{if(!isQuota(e))throw e;storageFull=true;return [];}) : [];
  // Keep exact saved parts from the previous 500-character planner resumable.
  if (pacing==='normal' && resume.length && !resume.every(p=>chunks[p.part-1]===p.text)) {
    const legacy=splitIntoChunks(text,500); if(resume.every(p=>legacy[p.part-1]===p.text))chunks=legacy;
  }
  const sections = { structure: chunks.map((audio, index) => ({ part: index + 1, audio })) } as Script;
  const voice = await generatePiperVoiceover(sections, { language:'en', voice:PIPER_VOICE, rate:0, pitch:0, volume:0 }, {
    signal, resumeParts: resume, synthesize,
    onPart: save ? async part => { if(!storageFull)try{await savePiperChunk(projectId,text,part,pacing);}catch(e){if(!isQuota(e))throw e;storageFull=true;} } : undefined,
    onProgress: (done, total) => progress(`Piper ovozi: ${done}/${total} qism ${save&&!storageFull ? 'saqlandi' : storageFull ? 'tayyor (xotira to‘la, vaqtincha)' : 'tayyor'}.`),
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
  const wav = await concatAudioToWav(buffers, pacing === 'suspense' ? 0.65 : 0.25,targetSeconds);
  if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  return {...wav, narration: {script, timings: chunks.map((text,i)=>({text, ...wav.intervals[i]!}))}};
}

/** Unsaved sample uses exactly the same chunking and pause rules as the full voice. */
export function generateHorrorPiperSample(pacing: PiperPacing, signal: AbortSignal, progress: (message: string) => void, synthesize?: (text: string) => Promise<Blob>) {
  return generateHorrorPiperVoice('', 'The rain stopped suddenly. Behind the old door, someone was breathing. Then, in the darkness, a voice whispered her name.', signal, progress, synthesize, pacing, false);
}

