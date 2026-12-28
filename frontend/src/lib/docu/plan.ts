import type { Script } from '@/types';
import { researchNicheId } from '@/lib/research-niche';
import { FILMS, type Film } from '@/lib/docu/films';

export const PLAN_KEY = 'nurauto_docu_plan';

export type SlotRole = 'chapter' | 'map' | 'archive' | 'portrait' | 'polaroid' | 'card';

export type DocuSlot = {
  id: string;
  role: SlotRole;
  sec: number;
  title?: string;
  sub?: string;
  caption?: string;
  date?: string;
  /** Flow prompt. Only image roles have one. */
  prompt?: string;
  /** Index into the ordered Flow results. */
  imageIndex?: number;
};

export type DocuPlan = {
  title: string;
  niche: string;
  durationSec: number;
  slots: DocuSlot[];
  images: string[];
};

const HISTORY = new Set(['entire_history', 'history', 'war_stories']);

export function isHistoryNiche(niche: string | undefined | null): boolean {
  if (!niche) return false;
  return HISTORY.has(researchNicheId(niche));
}

function years(text: string): string[] {
  return [...text.matchAll(/\b(1[0-9]{3}|20[0-2][0-9])\b/g)].map((m) => m[0]!);
}

function durationOf(script: Script): number {
  const fromParts = script.structure.reduce((n, p) => n + (p.durationSeconds || 0), 0);
  if (fromParts > 30) return fromParts;
  const raw = script.metadata?.totalDuration ?? '';
  const mm = raw.match(/(\d+)\s*:\s*(\d+)/);
  if (mm) return Number(mm[1]) * 60 + Number(mm[2]);
  const mins = raw.match(/(\d+)\s*(min|daqiqa)/i);
  if (mins) return Number(mins[1]) * 60;
  return 300;
}

export function buildDocuPlan(script: Script, niche: string): DocuPlan {
  const title = script.title.trim() || 'History documentary';
  const body = script.structure.map((p) => `${p.visual} ${p.audio}`).join(' ');
  const found = years(`${title} ${body}`);
  const start = found[0] ?? '';
  const end = found[found.length - 1] ?? start;
  const durationSec = durationOf(script);
  const extra = durationSec > 8 * 60 ? 2 : durationSec > 4 * 60 ? 1 : 0;

  const portrait = (n: number) =>
    `Full-body archival cutout portrait of a real historical figure tied to "${title}", standing, plain dark background, no text, no watermark, photorealistic`;
  const archive = (what: string) =>
    `Wide 16:9 archival photograph of ${what} in "${title}", era-accurate, full colour, no text, no watermark`;

  const slots: DocuSlot[] = [
    { id: 'flash', role: 'chapter', sec: 0.9, caption: 'Ink flash', title: title, sub: start || 'A historical documentary' },
    { id: 'polaroid', role: 'polaroid', sec: 7.2, caption: 'Arxiv karta', date: start, prompt: archive('the decisive person or object, framed like an old photograph') },
    ...Array.from({ length: 5 }, (_, i) => ({
      id: `portrait-${i + 1}`,
      role: 'portrait' as const,
      sec: i === 0 ? 8 : 0,
      caption: '2.5D kesim',
      prompt: portrait(i + 1),
    })),
    { id: 'chapter', role: 'chapter', sec: 4.4, title: 'Chapter 1', sub: title, caption: 'Bob sarlavhasi' },
    { id: 'map', role: 'map', sec: 22, caption: 'Xarita', title: title, date: start },
    { id: 'archive', role: 'archive', sec: 6.6, caption: 'Ken Burns', date: start, prompt: archive('the place where the story begins') },
    { id: 'card', role: 'card', sec: 5.6, caption: 'Polaroid kema', title: title, date: end || start, prompt: archive('the key object: a ship, document, weapon or building') },
  ];
  for (let i = 0; i < extra; i++) {
    slots.push({
      id: `archive-${i + 2}`,
      role: 'archive',
      sec: 6,
      caption: 'Ken Burns',
      date: end,
      prompt: archive(`a later turning point, beat ${i + 2}`),
    });
  }
  slots.push({ id: 'end', role: 'chapter', sec: 4.6, title: end || title, sub: 'The ending', caption: 'Yakun' });

  let imageIndex = 0;
  for (const slot of slots) {
    if (slot.prompt) slot.imageIndex = imageIndex++;
  }
  return { title, niche, durationSec, slots, images: [] };
}

export function planPrompts(plan: DocuPlan): string[] {
  return plan.slots
    .filter((s) => s.prompt)
    .map((s, i) => `#${String(i + 1).padStart(2, '0')} [${s.role}] ${s.prompt}`);
}

export function saveDocuPlan(plan: DocuPlan) {
  try { sessionStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch {}
}

export function loadDocuPlan(): DocuPlan | null {
  try {
    const raw = sessionStorage.getItem(PLAN_KEY);
    return raw ? (JSON.parse(raw) as DocuPlan) : null;
  } catch {
    return null;
  }
}

/** Place Flow images onto the slots they were asked for. Order is the plan order. */
export function assignImages(plan: DocuPlan, urls: string[]): DocuPlan {
  return { ...plan, images: urls.filter(Boolean) };
}

export function filmFromPlan(plan: DocuPlan): Film {
  const base = FILMS[0]!;
  const byRole = (role: SlotRole) =>
    plan.slots
      .filter((s) => s.role === role && s.imageIndex != null)
      .map((s) => plan.images[s.imageIndex!] ?? '')
      .filter(Boolean);
  const portraits = byRole('portrait');
  const polaroid = byRole('polaroid')[0];
  const archive = byRole('archive')[0];
  const card = byRole('card')[0];
  const date = plan.slots.find((s) => s.date)?.date ?? '';
  return {
    ...base,
    id: 'live',
    title: plan.title,
    niche: plan.niche,
    minutes: Math.max(1, Math.round(plan.durationSec / 60)),
    chapter: 'Chapter 1',
    chapterSub: plan.title,
    ending: date || plan.title,
    endingSub: 'The ending',
    polaroid: plan.title,
    polaroidDate: date,
    archiveDate: date,
    cardTitle: plan.title,
    cardDate: date,
    portraits: portraits.length ? portraits : base.portraits,
    polaroidSrc: polaroid,
    archiveSrc: archive,
    cardSrc: card,
  };
}
