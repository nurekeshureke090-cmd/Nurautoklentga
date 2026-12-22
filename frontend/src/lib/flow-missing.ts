import type { FlowMedia } from './flow-extension';
import type { StudioWork } from './unified-studio';
/** Append only valid missing slots. Never replace a previously saved image. */
export function appendMissingFlowMedia(current: StudioWork, expectedWorkId: string, items: FlowMedia[]): FlowMedia[] {
  if (current.id !== expectedWorkId || current.image) throw new Error('Loyiha o‘zgargan. Avvalgi rasmlar saqlangan.');
  if (new Set(items.map(item => item.id)).size !== items.length || items.some(item => !item.base64 || item.isVideo || !current.prompts?.some(p => p.id === item.id) || current.media.some(m => m.id === item.id))) throw new Error('Bu kadr allaqachon mavjud yoki loyiha o‘zgargan. Mavjud rasm almashtirilmadi.');
  return [...current.media, ...items];
}
