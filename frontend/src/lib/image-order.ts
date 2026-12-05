import type { ImageGenerationResponse, Script } from '@/types';

type SlotRef = { part: number; shot: number };
export type ImageOrderSlot = SlotRef & { src: string; prompt: string };

/** Return numbered prompt slots; filenames/arrival order alone are not proof of content. */
export function imageOrderSlots(image: ImageGenerationResponse, script: Script | null): ImageOrderSlot[] | null {
  if (image.complete === false) return null;
  const parts = new Map(image.images.map((part) => [part.part, part]));
  if (parts.size !== image.images.length) return null;
  const count = image.images.reduce((n, part) => n + (part.shots?.length || (part.imageUrl ? 1 : 0)), 0);
  // Script video always renders in script.structure order, then shot order.
  // Scene/custom projects use the original Flow prompt sequence.
  const refs: SlotRef[] = ((image.sourceKind === 'script' || !image.sourceKind) && script ? undefined : image.orderSlots) ?? (() => {
    const ordered = image.sceneFrames ? image.images : [
      ...(script?.structure.flatMap((p) => parts.get(p.part) ? [parts.get(p.part)!] : []) ?? []),
      ...image.images.filter((p) => !script?.structure.some((s) => s.part === p.part)),
    ];
    return ordered.flatMap((part) => Array.from({ length: part.shots?.length || (part.imageUrl ? 1 : 0) }, (_, shot) => ({ part: part.part, shot })));
  })();
  if (refs.length !== count || count !== image.totalImages || new Set(refs.map(({ part, shot }) => `${part}-${shot}`)).size !== count) return null;
  const slots: ImageOrderSlot[] = [];
  for (const ref of refs) {
    const part = parts.get(ref.part);
    const src = part?.shots?.length ? part.shots[ref.shot] : ref.shot === 0 ? part?.imageUrl : undefined;
    if (!part || !src || !Number.isInteger(ref.shot) || ref.shot < 0) return null;
    slots.push({ ...ref, src, prompt: part.shotPrompts?.[ref.shot] || part.imagePrompt });
  }
  if (image.sceneFrames && (image.sceneFrames.length !== count || slots.some((slot, i) => slot.src !== image.sceneFrames?.[i]))) return null;
  return slots;
}

/** Swap the actual media between prompt slots, not the prompts themselves. */
export function swapImageOrder(image: ImageGenerationResponse, script: Script | null, first: number, second: number): ImageGenerationResponse {
  const slots = imageOrderSlots(image, script);
  if (!slots || !Number.isInteger(first) || !Number.isInteger(second) || first < 0 || second < 0 || first >= slots.length || second >= slots.length || first === second) throw new Error('Kadr raqamlari noto‘g‘ri.');
  const a = slots[first]!, b = slots[second]!;
  const images = image.images.map((part) => {
    if (part.part !== a.part && part.part !== b.part) return part;
    const shots = part.shots?.length ? [...part.shots] : part.imageUrl ? [part.imageUrl] : [];
    if (part.part === a.part) shots[a.shot] = b.src;
    if (part.part === b.part) shots[b.shot] = a.src;
    return { ...part, shots, imageUrl: shots[0] };
  });
  const sceneFrames = image.sceneFrames ? [...image.sceneFrames] : undefined;
  if (sceneFrames) { sceneFrames[first] = b.src; sceneFrames[second] = a.src; }
  return { ...image, images, ...(sceneFrames ? { sceneFrames } : {}), orderSlots: slots.map(({ part, shot }) => ({ part, shot })), orderVerified: false, orderMethod: undefined };
}

/** Apply a complete permutation atomically; index describes the original image for each target slot. */
export function applyImagePermutation(image: ImageGenerationResponse, script: Script | null, sourceIndexes: number[]): ImageGenerationResponse {
  const slots = imageOrderSlots(image, script);
  if (!slots || sourceIndexes.length !== slots.length || new Set(sourceIndexes).size !== slots.length || sourceIndexes.some((n) => !Number.isInteger(n) || n < 0 || n >= slots.length)) throw new Error('AI rasm tartibi to‘liq emas. Mavjud rasmlar o‘zgartirilmadi.');
  const byPart = new Map(image.images.map((part) => [part.part, part.shots?.length ? [...part.shots] : part.imageUrl ? [part.imageUrl] : []]));
  const ordered = sourceIndexes.map((index) => slots[index]!.src);
  slots.forEach((slot, index) => { byPart.get(slot.part)![slot.shot] = ordered[index]!; });
  return { ...image, images: image.images.map((part) => { const shots = byPart.get(part.part)!; return { ...part, shots, imageUrl: shots[0] }; }), ...(image.sceneFrames ? { sceneFrames: ordered } : {}), orderSlots: slots.map(({ part, shot }) => ({ part, shot })), orderVerified: true, orderMethod: 'ai' };
}
