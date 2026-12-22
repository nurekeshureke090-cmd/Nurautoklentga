import type { FlowMedia } from './flow-extension';
import type { StudioWork } from './unified-studio';

export const MAX_FLOW_IMPORT_BYTES = 50 * 1024 * 1024;
export const FLOW_IMPORT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'] as const;

/** Add to one explicitly selected empty frame. Existing media is never replaced. */
export function appendExplicitFlowMedia(work: StudioWork, expectedWorkId: string, item: FlowMedia): FlowMedia[] {
  if (work.id !== expectedWorkId || work.image || !work.prompts?.some(p => p.id === item.id) || work.media.some(m => m.id === item.id)) throw new Error('Kadr mavjud yoki loyiha o‘zgargan. Saqlangan media almashtirilmadi.');
  const mime = item.mimeType.toLowerCase();
  if (!(FLOW_IMPORT_TYPES as readonly string[]).includes(mime) || item.isVideo !== mime.startsWith('video/') || !item.base64.startsWith(`data:${mime};base64,`) || item.base64.length <= `data:${mime};base64,`.length || item.base64.length > Math.ceil(MAX_FLOW_IMPORT_BYTES / 3) * 4 + 50) throw new Error('Media turi yoki hajmi noto‘g‘ri.');
  return [...work.media, { ...item }];
}
