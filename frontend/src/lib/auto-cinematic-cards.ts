import { imageFileUrl } from './api';
import { makeVisionThumbnail } from './visual-alignment';
import type { CinematicCardSelection } from './cinematic-card';
import type { ImageOrderSlot } from './image-order';

type VisionCard = { target: number; source: number; side: 'left' | 'right'; confidence: number };
export const isVideoSource = (src: string) => /^data:video\//i.test(src) || src.includes('/storage/videos/');

/** Sends real, resized images to the explicitly selected multimodal provider. */
export async function suggestCinematicCards(options: {
  slots: ImageOrderSlot[]; provider: 'groq' | 'gemini'; key: string; signal: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  request?: typeof fetch; thumbnail?: (src: string) => Promise<string>;
}): Promise<CinematicCardSelection[]> {
  const { slots, provider, key, signal } = options;
  if (!key.trim()) throw new Error('Tanlangan ko‘rish AI kalitini Sozlamalarga kiriting.');
  if (!slots.length || slots.length > 200) throw new Error('1–200 ta kadr kerak.');
  const inputs = slots.flatMap((slot, i) => !slot.src || isVideoSource(slot.src) ? [] : [{ id: i + 1, slot }]);
  if (inputs.length < 2) throw new Error('Kamida ikkita rasm kerak; video kliplar ko‘rish tahliliga yuborilmaydi.');
  const req = options.request ?? fetch, thumbnail = options.thumbnail ?? makeVisionThumbnail;
  const post = async (body: object) => {
    if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    const response = await req('/api/visual-match', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, provider, key }), signal });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) throw new Error(data?.message || 'AI rasmlarni tahlil qilmadi.');
    return data;
  };
  const frames: Array<{ id: number; description: string; prompt: string }> = [];
  const batchSize = provider === 'groq' ? 3 : 4;
  for (let i = 0; i < inputs.length; i += batchSize) {
    if (signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    const batch = inputs.slice(i, i + batchSize);
    const images = await Promise.all(batch.map(async ({ id, slot }) => ({ id, data: await thumbnail(imageFileUrl(slot.src)) })));
    const data = await post({ action: 'describe', images });
    if (!Array.isArray(data.images) || data.images.length !== batch.length) throw new Error('AI barcha rasmlarni ko‘rmadi.');
    for (const item of batch) {
      const match = data.images.filter((x: { id: number; description: unknown }) => x.id === item.id && typeof x.description === 'string' && x.description.trim());
      if (match.length !== 1) throw new Error('AI rasm tavsiflarini to‘liq qaytarmadi.');
      frames.push({ id: item.id, description: match[0].description.trim().slice(0, 400), prompt: (item.slot.prompt || '').slice(0, 240) });
    }
    options.onProgress?.(Math.min(i + batchSize, inputs.length), inputs.length);
  }
  const data = await post({ action: 'suggest-cards', frames });
  const cards: VisionCard[] = data.cards;
  const ids = new Set(inputs.map(x => x.id));
  if (!Array.isArray(cards) || cards.length > Math.min(20, Math.ceil(inputs.length / 3)) || cards.some(x => !x || !ids.has(x.target) || !ids.has(x.source) || x.target === x.source || !['left', 'right'].includes(x.side) || typeof x.confidence !== 'number' || !Number.isFinite(x.confidence) || x.confidence < 0.7 || x.confidence > 1) || new Set(cards.map(x => x.target)).size !== cards.length) throw new Error('AI noto‘g‘ri kartalar qaytardi. Mavjud ish o‘zgartirilmadi.');
  return cards.map(({ target, source, side }) => ({ target, source, side, style: 'light' }));
}

/** Preserve all user cards; AI only fills targets that do not yet have a card. */
export function mergeSuggestedCards(existing: readonly CinematicCardSelection[], suggested: readonly CinematicCardSelection[]): CinematicCardSelection[] {
  const occupied = new Set(existing.map(item => item.target));
  const added: CinematicCardSelection[] = [];
  for (const card of suggested) if (!occupied.has(card.target)) { occupied.add(card.target); added.push(card); }
  return [...existing, ...added].sort((a, b) => a.target - b.target);
}
