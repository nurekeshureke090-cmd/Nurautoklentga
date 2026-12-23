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


/** Explicitly distinguish the generic Flow image pipeline from the unfinished coded Horror renderer. */
export function confirmHorrorImageFlow(niche: string, confirm: (message: string) => boolean): boolean {
  if (niche !== 'horror' && niche !== 'horror_espanol') return true;
  return confirm('Bu tugma kodli Horror animatsiyasini emas, Google Flow’da statik rasmlarni yaratadi. Reference Horror animatsiya renderi hali saytga ulanmagan. Rasmlar uchun Flow kvotasi yoki kredit sarflanishi mumkin. Shunga qaramay, statik rasmlarni yaratishni xohlaysizmi? Mavjud ishlar o‘zgarmaydi.');
}
