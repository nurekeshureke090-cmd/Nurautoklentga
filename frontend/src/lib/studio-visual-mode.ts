import type { FlowItem } from './flow-extension';

export type StudioVisualMode = 'images' | 'veo';

/** Old saved projects without a selection retain their original image workflow. */
export function studioVisualMode(value: unknown): StudioVisualMode | null {
  if (value === undefined || value === 'images') return 'images';
  if (value === 'veo') return 'veo';
  return null;
}

/** The existing bridge is image-only. Never send video through its legacy image path. */
export function canStartImageFlow(mode: unknown, prompts: readonly FlowItem[]): boolean {
  return studioVisualMode(mode) === 'images' && prompts.length > 0 && prompts.every(item => item.mode === 'image');
}
