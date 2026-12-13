import { beatStartsFromWords, type WordTime } from './word-sync';
import type { ImageGenerationResponse, Script, ScriptPart, VoiceoverResponse } from '@/types';

export interface SyncFrame { num: number; prompt: string; src: string; startSec: number; durationSec: number; sceneNum: number; voiceText: string }
export interface SyncAudio { part: number; src: string; startSec: number; durationSec: number }
export interface SyncTimeline { frames: SyncFrame[]; audio: SyncAudio[]; durationSec: number }

export function narrationOf(part: Pick<ScriptPart, 'audio' | 'content'>): string {
  return (part.audio || '').trim() || (part.content || '').trim();
}

// Exact script identity, deliberately not just a part number: two projects
// often both contain "part 1" and must never share visuals by accident.
export function scriptSignature(script: Script): string {
  return JSON.stringify(script.structure.map((p) => [p.part, narrationOf(p), p.visual || '']));
}

export async function buildSynchronizedTimeline(
  script: Script, voiceover: VoiceoverResponse, image: ImageGenerationResponse,
  measureDuration: (url: string) => Promise<number>, resolveAudio: (url: string) => string,
  resolveImage: (url: string) => string,
  /** Optional word-level timestamps for one audio file (Whisper); null = fall back to word-count timing. */
  wordTimes?: (audioSrc: string) => Promise<WordTime[] | null>,
  onProgress?: (message: string) => void,
): Promise<SyncTimeline> {
  if (!script.structure.length) throw new Error('Ssenariy qismlari yo‘q.');
  if (voiceover.sceneProjectId) throw new Error('Bu ovoz sahna rejasi uchun yaratilgan. Ssenariy ovozini yarating yoki Montajga o‘ting.');
  if (image.sourceKind !== 'script' || image.scriptSignature !== scriptSignature(script)) {
    throw new Error('Rasmlar bu ssenariyga bog‘lanmagan. Ularni ssenariydan qayta tanlang yoki yarating. Sahna rejasidan yaratilgan rasmlar Montaj uchun.');
  }
  if (image.complete === false) throw new Error('Ba’zi rasmlar olinmagan. To‘liq kadrlar kerak.');
  if (!image.orderVerified) throw new Error('Rasm tartibi tasdiqlanmagan. Rasm studiyasida har bir raqamni tekshirib, kerak bo‘lsa almashtiring.');
  const audioMap = new Map(voiceover.parts.map((p) => [p.part, p]));
  const imageMap = new Map(image.images.map((p) => [p.part, p]));
  if (audioMap.size !== voiceover.parts.length || imageMap.size !== image.images.length || new Set(script.structure.map((p) => p.part)).size !== script.structure.length) {
    throw new Error('Takrorlangan qism raqami bor — ssenariy va natijalarni tekshiring.');
  }
  if (image.images.some((part) => !script.structure.some((p) => p.part === part.part))) throw new Error('Rasmlar orasida bu ssenariyga tegishli bo‘lmagan qism bor.');
  const frames: SyncFrame[] = [];
  const audio: SyncAudio[] = [];
  let cursor = 0;
  for (const part of script.structure) {
    const voice = audioMap.get(part.part);
    const visual = imageMap.get(part.part);
    if (!voice?.audioUrl || !visual) throw new Error(`${part.part}-qism uchun ovoz yoki rasm yetishmaydi.`);
    if (voice.text.trim() !== narrationOf(part)) throw new Error(`${part.part}-qism ovozi joriy ssenariyga mos emas. Ovoz yaratilgan matnni tekshiring.`);
    const shots = (visual.shots?.length ? visual.shots : [visual.imageUrl || '']).filter(Boolean);
    if (!shots.length) throw new Error(`${part.part}-qism uchun rasm yetishmaydi.`);
    if ((voice.chunks ?? 1) > 1 && !voice.audioChunks?.length) throw new Error('Eski ko‘p bo‘lakli ovozning aniq vaqti noma’lum. Avval ovozni yuklab oling, keyin qayta yarating.');
    const chunks = voice.audioChunks?.length ? voice.audioChunks : [voice.audioUrl];
    let duration = 0;
    const heard: WordTime[] = [];
    let heardOk = !!wordTimes && !!visual.shotNarrations?.length && shots.length > 1;
    for (const chunk of chunks) {
      const audioSrc = resolveAudio(chunk);
      const length = await measureDuration(audioSrc);
      if (!Number.isFinite(length) || length <= 0) throw new Error(`${part.part}-qism ovozining davomiyligini aniqlab bo‘lmadi.`);
      audio.push({ part: part.part, src: audioSrc, startSec: cursor + duration, durationSec: length });
      if (heardOk && wordTimes) {
        onProgress?.(`${part.part}-qism: so‘zlar vaqti aniqlanmoqda (Whisper)…`);
        const words = await wordTimes(audioSrc);
        if (words) heard.push(...words.map((w) => ({ ...w, start: w.start + duration, end: w.end + duration })));
        else heardOk = false;
      }
      duration += length;
    }
    const beats = visual.shotNarrations;
    const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
    if (beats && (beats.length !== shots.length || beats.some(b => typeof b !== 'string' || !b.trim()) || clean(beats.join(' ')) !== clean(narrationOf(part)))) throw new Error(`${part.part}-qism kadr matnlari ssenariyga mos emas.`);
    const weights = beats?.map(b => b.trim().split(/\s+/).length) ?? shots.map(() => 1);
    const total = weights.reduce((a,b)=>a+b,0);
    const wordStarts = heardOk && beats ? beatStartsFromWords(beats, heard, duration) : null;
    let offset = 0;
    shots.forEach((shot, index) => {
      let start = cursor + duration * offset / total;
      offset += weights[index]!;
      let end = cursor + duration * offset / total;
      if (wordStarts) {
        start = cursor + wordStarts[index]!;
        end = cursor + (wordStarts[index + 1] ?? duration);
      }
      frames.push({ num: frames.length + 1, prompt: visual.shotPrompts?.[index] || visual.imagePrompt, src: resolveImage(shot), startSec: start, durationSec: end - start, sceneNum: part.part, voiceText: beats?.[index] ?? narrationOf(part) });
    });
    cursor += duration;
  }
  return { frames, audio, durationSec: cursor };
}

/** Read the actual playable media duration, not an estimate from script length. */
export function measureAudioDuration(src: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const element = document.createElement('audio');
    const timer = setTimeout(() => finish(new Error('Ovoz yuklanishi vaqtida tugamadi.')), 30000);
    const finish = (error?: Error) => {
      clearTimeout(timer);
      const duration = element.duration;
      element.removeAttribute('src');
      element.load();
      if (error) reject(error);
      else if (Number.isFinite(duration) && duration > 0) resolve(duration);
      else reject(new Error('Ovoz davomiyligi noma’lum.'));
    };
    element.preload = 'metadata';
    element.onloadedmetadata = () => finish();
    element.onerror = () => finish(new Error('Ovoz faylini ochib bo‘lmadi.'));
    element.src = src;
    element.load();
  });
}

/** Round shared boundaries rather than individual lengths so no gaps accumulate. */
export function frameRange(startSec: number, durationSec: number, fps: number): { from: number; durationInFrames: number } {
  const from = Math.round(startSec * fps);
  const end = Math.round((startSec + durationSec) * fps);
  return { from, durationInFrames: Math.max(1, end - from) };
}

export async function buildSceneTimeline(
  scenes: Array<{ num: number; voiceText: string; frames: Array<{ prompt: string }> }>,
  voiceover: VoiceoverResponse, sceneFrames: Array<string | null>,
  measureDuration: (url: string) => Promise<number>, resolveAudio: (url: string) => string,
  resolveImage: (url: string) => string,
): Promise<SyncTimeline> {
  if (!scenes.length || voiceover.parts.length !== scenes.length) throw new Error('Sahnalarga mos ovozlar yetishmaydi. Ovoz studiyasida «Sahnalar uchun ovoz»ni yarating.');
  if (sceneFrames.length !== scenes.reduce((n, scene) => n + scene.frames.length, 0) || sceneFrames.some((url) => !url)) {
    throw new Error('Sahna rejasidagi ba’zi rasmlar yetishmayapti.');
  }
  let cursor = 0;
  let imageIndex = 0;
  const frames: SyncFrame[] = [];
  const audio: SyncAudio[] = [];
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i]!;
    const voice = voiceover.parts[i];
    if (!scene.voiceText.trim() || !voice?.audioUrl || voice.text.trim() !== scene.voiceText.trim() || !scene.frames.length) {
      throw new Error(`${scene.num}-sahna matni, ovozi yoki kadri mos emas. Sahna ovozini qayta tekshiring.`);
    }
    if ((voice.chunks ?? 1) > 1 && !voice.audioChunks?.length) throw new Error('Eski ko‘p bo‘lakli ovozning aniq vaqti noma’lum. Avval ovozni yuklab oling, keyin qayta yarating.');
    const chunks = voice.audioChunks?.length ? voice.audioChunks : [voice.audioUrl];
    let duration = 0;
    for (const chunk of chunks) {
      const audioSrc = resolveAudio(chunk);
      const length = await measureDuration(audioSrc);
      if (!Number.isFinite(length) || length <= 0) throw new Error(`${scene.num}-sahna ovozi davomiyligi noma’lum.`);
      audio.push({ part: scene.num, src: audioSrc, startSec: cursor + duration, durationSec: length });
      duration += length;
    }
    scene.frames.forEach((frame, index) => {
      const start = cursor + duration * index / scene.frames.length;
      const end = cursor + duration * (index + 1) / scene.frames.length;
      frames.push({ num: imageIndex + 1, prompt: frame.prompt, src: resolveImage(sceneFrames[imageIndex]!), startSec: start, durationSec: end - start, sceneNum: scene.num, voiceText: scene.voiceText });
      imageIndex++;
    });
    cursor += duration;
  }
  return { frames, audio, durationSec: cursor };
}
