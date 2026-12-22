import type { FlowItem, FlowMedia } from './flow-extension';
import type { ImageGenerationResponse, ImagePart, Script } from '@/types';

/** Build partial results in prompt order; never pretend missing frames exist. */
export function buildFlowResults(
  items: FlowItem[], media: ReadonlyMap<string, FlowMedia>, script: Script | null,
  sceneProjectId?: string, scenePromptList?: string,
): ImageGenerationResponse {
  const groups = new Map<number, Array<{ index: number; url: string; prompt: string; beatText?: string }>>();
  const sceneFrames: Array<string | null> = items.map(() => null);
  items.forEach((item, index) => {
    const data = media.get(item.id);
    if (!data?.base64) return;
    const match = /^(\d+)-(\d+)$/.exec(item.id);
    if (!match) return;
    const part = Number(match[1]);
    const shot = Number(match[2]);
    if (!Number.isSafeInteger(part) || part < 1 || !Number.isSafeInteger(shot)) return;
    const mime = data.isVideo ? (/^video\/(mp4|webm)$/i.test(data.mimeType) ? data.mimeType : 'video/mp4') : (/^image\/(png|jpeg|webp|gif)$/i.test(data.mimeType) ? data.mimeType : 'image/png');
    const url = data.base64.startsWith('data:') ? data.base64 : `data:${mime};base64,${data.base64}`;
    sceneFrames[index] = url;
    const entries = groups.get(part) ?? [];
    entries.push({ index: shot, url, prompt: item.prompt, beatText: item.beatText });
    groups.set(part, entries);
  });
  const images: ImagePart[] = Array.from(groups.entries()).sort(([a], [b]) => a - b).map(([part, entries]) => {
    entries.sort((a, b) => a.index - b.index);
    const existing = script?.structure.find((p) => p.part === part);
    const first = entries[0]!;
    return {
      part, type: existing?.type ?? 'story_1', timecode: existing?.timecode ?? `${part - 1}:00 - ${part}:00`,
      durationSeconds: existing?.durationSeconds ?? 30, content: existing?.content ?? first.prompt,
      visual: existing?.visual ?? first.prompt, audio: existing?.audio ?? first.prompt,
      tone: existing?.tone ?? 'informative', imagePrompt: first.prompt, imageUrl: first.url,
      shots: entries.map((e) => e.url), shotPrompts: entries.map((e) => e.prompt),
      ...(entries.every(e => !!e.beatText) ? { shotNarrations: entries.map(e => e.beatText!) } : {}),
    };
  });
  // Keep the original prompt sequence, even if part numbers or delivery order differ.
  // The bridge cannot prove which Flow result corresponds to which number.
  const slotsById = new Map<string, { part: number; shot: number }>();
  for (const [part, entries] of groups) {
    entries.sort((a, b) => a.index - b.index);
    entries.forEach((entry, shot) => slotsById.set(`${part}-${entry.index}`, { part, shot }));
  }
  const orderSlots = items.map((item) => slotsById.get(item.id));
  return {
    orderVerified: false,
    ...(orderSlots.every((slot) => slot != null) ? { orderSlots: orderSlots as Array<{ part: number; shot: number }> } : {}),
    images, totalImages: images.reduce((n, p) => n + (p.shots?.length ?? 0), 0),
    ...(sceneProjectId && scenePromptList ? { sceneProjectId, scenePromptList, sceneFrames } : {}),
  };
}
