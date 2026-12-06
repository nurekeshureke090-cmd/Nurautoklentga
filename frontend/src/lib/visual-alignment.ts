import type { ImageGenerationResponse, Script, VoiceoverResponse } from '@/types';
import { imageOrderSlots } from './image-order';
import { narrationOf, scriptSignature } from './synchronized-timeline';

export type VisualTarget = { id: number; text: string; prompt: string };
export type VisualDescription = { id: number; description: string };

/** Approximate equal-duration text windows; not a word-level audio transcript. */
export function splitNarration(text: string, count: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!count || !words.length) return [];
  const chars = words.map((word) => word.length + 1);
  const total = chars.reduce((a, b) => a + b, 0);
  const groups: string[][] = Array.from({ length: count }, () => []);
  let cursor = 0;
  words.forEach((word, i) => { const group = Math.min(count - 1, Math.floor((cursor + chars[i]! / 2) * count / total)); groups[group]!.push(word); cursor += chars[i]!; });
  return groups.map((group, i) => (group.join(' ') || words[Math.min(words.length - 1, Math.floor(i * words.length / count))]!).slice(0, 320));
}

export function buildVisualTargets(image: ImageGenerationResponse, script: Script | null, voiceover: VoiceoverResponse | null, scenes?: Array<{ voiceText: string; frames: Array<unknown> }>): VisualTarget[] {
  const slots = imageOrderSlots(image, script);
  if (!slots || !slots.length || slots.length > 200) throw new Error('To‘liq 1–200 ta rasm kerak. Mavjud rasmlar saqlanadi.');
  if (!voiceover) throw new Error('Avval Ovoz studiyasida shu ssenariy uchun ovoz yarating.');
  const texts: string[] = [];
  if (image.sceneFrames) {
    if (!image.sceneProjectId || voiceover.sceneProjectId !== image.sceneProjectId || !scenes || scenes.length !== voiceover.parts.length) throw new Error('Shu sahna rejasiga tegishli ovozni yarating.');
    scenes.forEach((scene, i) => {
      if (!scene.voiceText.trim() || voiceover.parts[i]?.text.trim() !== scene.voiceText.trim() || !scene.frames.length) throw new Error(`${i + 1}-sahna ovozi matnga mos emas.`);
      texts.push(...splitNarration(scene.voiceText, scene.frames.length));
    });
  } else {
    if (!script || image.sourceKind !== 'script' || image.scriptSignature !== scriptSignature(script) || voiceover.sceneProjectId) throw new Error('Rasmlar va ovoz ssenariyga bog‘lanishi kerak.');
    for (const part of script.structure) {
      const narration = narrationOf(part);
      const voice = voiceover.parts.find((v) => v.part === part.part);
      if (!narration || voice?.text.trim() !== narration) throw new Error(`${part.part}-qism ovozi ssenariyga mos emas.`);
      const count = slots.filter((slot) => slot.part === part.part).length;
      if (!count) throw new Error(`${part.part}-qism rasmlari yo‘q.`);
      const beats = image.images.find(p => p.part === part.part)?.shotNarrations;
      if (beats) {
        const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
        if (beats.length !== count || beats.some(b => typeof b !== 'string' || !b.trim()) || clean(beats.join(' ')) !== clean(narration)) throw new Error(`${part.part}-qism kadr matnlari ssenariyga mos emas.`);
        texts.push(...beats.map(b=>b.slice(0,320)));
      } else texts.push(...splitNarration(narration, count));
    }
  }
  if (texts.length !== slots.length) throw new Error('Rasm va ovoz qismlari soni mos emas.');
  return slots.map((slot, i) => ({ id: i + 1, text: texts[i]!, prompt: slot.prompt.slice(0, 240) }));
}

/** Decode and shrink images in the browser before upload. Videos are intentionally rejected. */
export async function makeVisionThumbnail(src: string): Promise<string> {
  if (/^data:video\//i.test(src) || /\/storage\/videos\//i.test(src)) throw new Error('AI moslash hozir faqat rasmlarni qo‘llaydi, video kadrlarni emas.');
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => finish('Rasmni ochish vaqti tugadi.'), 20000);
    const finish = (error?: string) => {
      clearTimeout(timer); img.onload = null; img.onerror = null;
      if (error) { reject(new Error(error)); return; }
      try {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const context = canvas.getContext('2d'); if (!context) throw new Error('Canvas mavjud emas');
        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        const result = canvas.toDataURL('image/jpeg', 0.7).split(',')[1];
        if (!result || result.length > 250000) throw new Error('Rasm hajmi katta');
        resolve(result);
      } catch { reject(new Error('Rasmni AI uchun tayyorlab bo‘lmadi. Rasm manzilini tekshiring.')); }
    };
    img.onload = () => finish(); img.onerror = () => finish('Rasmni ochib bo‘lmadi.');
    img.src = src;
  });
}

export async function aiOrderImages(options: {
  sources: string[]; targets: VisualTarget[]; key: string; signal: AbortSignal; provider?: 'gemini' | 'groq';
  onProgress?: (done: number, total: number) => void;
  thumbnail?: (src: string) => Promise<string>;
  request?: typeof fetch;
  cache?: Map<string, string>;
}): Promise<number[]> {
  const { sources, targets, key, signal } = options;
  if (!key.trim()) throw new Error('Sozlamalarda tanlangan AI kalitini kiriting.');
  if (sources.length !== targets.length || !sources.length || sources.length > 200) throw new Error('Rasm va ssenariy ro‘yxati mos emas.');
  const request = options.request ?? fetch;
  const thumbnail = options.thumbnail ?? makeVisionThumbnail;
  const descriptions: VisualDescription[] = [];
  const wait = (ms: number) => new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('Bekor qilindi', 'AbortError')); return; }
    const onAbort = () => { clearTimeout(timer); reject(new DOMException('Bekor qilindi', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  const post = async (body: unknown) => {
    for (let attempt = 0; ; attempt++) {
      const res = await request('/api/visual-match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
      const result = await res.json().catch(() => null);
      if (res.status === 429 && attempt < 3) { await wait(15000 * (attempt + 1)); continue; }
      if (!res.ok || !result?.success) throw new Error(result?.message || `AI xatosi: HTTP ${res.status}`);
      return result;
    }
  };
  const provider = options.provider ?? 'gemini';
  const batchSize = provider === 'groq' ? 3 : 4;
  for (let i = 0; i < sources.length; i += batchSize) {
    if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    const batch = sources.slice(i, i + batchSize);
    const missing = batch.flatMap((src, j) => options.cache?.has(src) ? [] : [{ id: i + j + 1, src }]);
    if (missing.length) {
      const images = await Promise.all(missing.map(async ({ id, src }) => ({ id, data: await thumbnail(src) })));
      if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      const data = await post({ action: 'describe', provider, key, images });
      if (!Array.isArray(data.images) || data.images.length !== images.length) throw new Error('AI barcha rasmlarni tahlil qilmadi.');
      for (const image of images) {
        const matches = data.images.filter((x: VisualDescription) => x.id === image.id && typeof x.description === 'string' && x.description.trim());
        if (matches.length !== 1) throw new Error('AI rasm tavsiflarini to‘liq qaytarmadi.');
        const description = matches[0].description.trim().slice(0, 400);
        const src = sources[image.id - 1]!;
        options.cache?.set(src, description);
        descriptions.push({ id: image.id, description });
      }
    }
    batch.forEach((src, j) => {
      const id = i + j + 1;
      if (!descriptions.some((entry) => entry.id === id)) {
        const description = options.cache?.get(src);
        if (description) descriptions.push({ id, description });
      }
    });
    options.onProgress?.(Math.min(i + batchSize, sources.length), sources.length);
  }
  descriptions.sort((a, b) => a.id - b.id);
  if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  const data = await post({ action: 'match', provider, key, targets, descriptions });
  const ids = data.imageIdsBySlot;
  if (!Array.isArray(ids) || ids.length !== sources.length || ids.some((id: unknown) => !Number.isInteger(id) || (id as number) < 1 || (id as number) > sources.length) || new Set(ids).size !== sources.length) throw new Error('AI noto‘g‘ri tartib qaytardi. Mavjud rasmlar o‘zgartirilmadi.');
  return ids.map((id: number) => id - 1);
}
