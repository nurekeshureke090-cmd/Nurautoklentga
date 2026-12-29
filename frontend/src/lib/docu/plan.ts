import type { Script } from '@/types';
import { researchNicheId } from '@/lib/research-niche';
import { narrationOf } from '@/lib/synchronized-timeline';
import { beatLabel } from '@/lib/archival-film';
import { FILMS, type Film, type MapTheme } from '@/lib/docu/films';
import type { MapPhase } from '@/lib/docu/beats';
import { snapshotYears } from './historical-years';
import { placesIn, sceneRole, themeFromScript } from './scene-planning';
export { themeFromScript } from './scene-planning';

export const PLAN_KEY = 'nurauto_docu_plan';

export type SlotRole = 'chapter' | 'map' | 'archive' | 'portrait' | 'polaroid' | 'card';

const VISUAL_ROLES = ['archive', 'portrait', 'polaroid', 'archive', 'card'] as const;
export type VisualRole = (typeof VISUAL_ROLES)[number] | 'map';

const ROLE_RE = /\[(archive|portrait|polaroid|map|card)\]/;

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

export function visualRole(prompt: string | undefined): VisualRole | null {
  const match = ROLE_RE.exec(prompt ?? '');
  return (match?.[1] as VisualRole | undefined) ?? null;
}

/** Narration slices whose cleaned join matches the original, so voice sync stays valid. */
export function splitBeats(text: string, targetWords = 20): string[] {
  const words = text.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (!words.length) return [];
  const groups = Math.min(12, Math.max(1, Math.ceil(words.length / targetWords)));
  const size = Math.ceil(words.length / groups);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += size) out.push(words.slice(i, i + size).join(' '));
  return out;
}

function promptFor(role: VisualRole, title: string, beat: string): string {
  const line = beat.replace(/\s+/g, ' ').trim().slice(0, 240);
  const ban = `Show only this moment from "${title}". No map, no arrows, no letters, no watermark, no unrelated scene.`;
  if (role === 'portrait') return `Historical visual reconstruction of the person in this script moment, full body centered, all silhouette inside frame, flat saturated green chroma-key background (#00ff00), no shadows, no green clothing. ${ban} Script: "${line}"`;
  if (role === 'map') return `Wide historical landscape establishing shot as fallback for a separately coded locator map. ${ban} Script: "${line}"`;
  if (role === 'polaroid') return `Close archival photograph of the person or object in this script moment. ${ban} Script: "${line}"`;
  if (role === 'card') return `Archival photograph of the object in this script moment, 16:9. ${ban} Script: "${line}"`;
  return `Wide 16:9 archival photograph of the place or event in this script moment. ${ban} Script: "${line}"`;
}

export type HistoryFlowItem = { id: string; prompt: string; mode: 'image'; beatText: string };

/**
 * Shot plan for a history documentary. Each prompt names where the picture goes
 * (archive, portrait, polaroid, map, card) and the narration beat it must match.
 */
export function historyFlowItems(script: Script): HistoryFlowItem[] {
  const title = script.title.trim() || 'History documentary';
  const items: HistoryFlowItem[] = [];
  // Aim for faster archival cuts, with a conservative budget for the 200-image Flow limit.
  const totalWords = script.structure.reduce((sum, part) => sum + narrationOf(part).trim().split(/\s+/).filter(Boolean).length, 0);
  const targetWords = Math.max(18, Math.ceil(totalWords / Math.max(1, 200 - script.structure.length)));
  for (const part of script.structure) {
    const beats = splitBeats(narrationOf(part), targetWords);
    beats.forEach((beat, shot) => {
      const role = sceneRole(beat);
      items.push({
        id: `${part.part}-${shot}`,
        prompt: `#${String(items.length + 1).padStart(2, '0')} [${role}] ${promptFor(role, title, beat)}`,
        mode: 'image',
        beatText: beat,
      });
    });
  }
  return items;
}

export function historyTheme(title: string, date?: string, scriptText = ''): MapTheme {
  return themeFromScript(`${title} ${date ?? ''} ${scriptText}`, title);
}

type MontageInput = {
  prompt: string;
  src?: string | null;
  voiceText?: string;
  sceneNum: number;
  archive?: { src: string; name: string; source?: string };
  portraitCutout?: { src: string; name?: string; generated: boolean };
  mapOverlay?: unknown;
};

/** Place each generated image into the competitor montage recipe named in its prompt. */
export function applyCompetitorMontage<T extends MontageInput>(frames: T[], title: string): Array<T & {
  look: 'archival-film';
  historyPortraitBackdrop?: boolean;
  portraitBackground?: string;
  historyReconstruction?: boolean;
  chapterCard?: { eyebrow: string; title: string; date?: string };
  polaroid?: { caption: string; side: 'left' | 'right' };
  portraitLayers?: Array<{ src: string; name?: string; x?: number; width?: number; delaySec?: number }>;
  card?: { src: string; side: 'left' | 'right'; style: 'light' };
  historyMapPhase?: MapPhase;
  historyTheme?: MapTheme;
  transition?: 'ink-flash';
  label?: string;
}> {
  return frames.map((frame, index) => {
    const role = visualRole(frame.prompt);
    const date = beatLabel(frame.voiceText);
    const narration = frame.voiceText ?? '';
    const codedMap = !frame.mapOverlay && (role === 'map' || sceneRole(narration) === 'map') && (placesIn(narration).length > 0 || snapshotYears(narration).length > 0);
    const archive = codedMap ? undefined : frame.archive;
    const cutout = codedMap ? undefined : frame.portraitCutout;
    const side = index % 2 === 0 ? 'left' as const : 'right' as const;
    const backdrop=frames.find(other=>other.sceneNum===frame.sceneNum && other!==frame && visualRole(other.prompt)==='archive' && !!other.src)?.src;
    const portraitLayers = cutout ? [{ src: cutout.src, name: cutout.name, x: side === 'left' ? 12 : 48, width: 40, delaySec: 0.2 }] : undefined;
    return {
      ...frame,
      look: 'archival-film' as const,
      ...(date ? { label: date } : {}),
      ...(!codedMap && !cutout && archive && role === 'portrait' ? { historyPortraitBackdrop: true } : {}),
      ...(codedMap ? { historyMapPhase: 'fill' as const, historyTheme: themeFromScript(narration, title) } : {}),
      ...(portraitLayers ? { portraitLayers, historyPortraitBackdrop: !!cutout?.generated || role === 'portrait', historyReconstruction: !!cutout?.generated, ...(backdrop?{portraitBackground:backdrop}:{}) } : {}),
      ...(!codedMap && !cutout && archive ? { card: { src: archive.src, side, style: 'light' as const } } : {}),
      ...(!codedMap && !cutout && !archive && frame.src && (role === 'polaroid' || role === 'portrait') ? { polaroid: { caption: role === 'portrait' ? 'Historical reconstruction' : date || '', side } } : {}),
      ...(!codedMap && !cutout && !archive && role === 'card' && frame.src ? { card: { src: frame.src, side, style: 'light' as const } } : {}),
    };
  });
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
  const portrait = () => promptFor('portrait', title, title).replace('flat saturated green chroma-key background (#00ff00), no shadows, no green clothing', 'plain dark background');
  const archive = (what: string) => promptFor('archive', title, what);
  const slots: DocuSlot[] = [
    { id: 'flash', role: 'chapter', sec: 0.9, caption: 'Ink flash', title, sub: start || title },
    { id: 'polaroid', role: 'polaroid', sec: 7.2, caption: 'Arxiv karta', date: start, prompt: promptFor('polaroid', title, 'the decisive person or object') },
    ...Array.from({ length: 5 }, (_, i) => ({
      id: `portrait-${i + 1}`,
      role: 'portrait' as const,
      sec: i === 0 ? 8 : 0,
      caption: '2.5D kesim',
      prompt: portrait(),
    })),
    { id: 'chapter', role: 'chapter', sec: 4.4, title, sub: title, caption: 'Bob sarlavhasi' },
    { id: 'map', role: 'map', sec: 22, caption: 'Xarita', title, date: start },
    { id: 'archive', role: 'archive', sec: 6.6, caption: 'Ken Burns', date: start, prompt: archive('the place where the story begins') },
    { id: 'card', role: 'card', sec: 5.6, caption: 'Polaroid kema', title, date: end || start, prompt: promptFor('card', title, 'the key object') },
  ];
  for (let i = 0; i < extra; i++) {
    slots.push({ id: `archive-${i + 2}`, role: 'archive', sec: 6, caption: 'Ken Burns', date: end, prompt: archive(`a later turning point ${i + 2}`) });
  }
  slots.push({ id: 'end', role: 'chapter', sec: 4.6, title: end || title, sub: 'The ending', caption: 'Yakun' });
  let imageIndex = 0;
  for (const slot of slots) if (slot.prompt) slot.imageIndex = imageIndex++;
  return { title, niche, durationSec, slots, images: [] };
}

export function planPrompts(plan: DocuPlan): string[] {
  return plan.slots.filter((s) => s.prompt).map((s, i) => `#${String(i + 1).padStart(2, '0')} [${s.role === 'portrait' ? 'portrait' : s.role}] ${s.prompt}`);
}

export function saveDocuPlan(plan: DocuPlan) {
  try { sessionStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch { /* browser only */ }
}

export function loadDocuPlan(): DocuPlan | null {
  try {
    const raw = sessionStorage.getItem(PLAN_KEY);
    return raw ? (JSON.parse(raw) as DocuPlan) : null;
  } catch {
    return null;
  }
}

export function assignImages(plan: DocuPlan, urls: string[]): DocuPlan {
  return { ...plan, images: urls.filter(Boolean) };
}

export function filmFromPlan(plan: DocuPlan): Film {
  const base = FILMS[0]!;
  const byRole = (role: SlotRole) =>
    plan.slots.filter((s) => s.role === role && s.imageIndex != null).map((s) => plan.images[s.imageIndex!] ?? '').filter(Boolean);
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
    portraits: byRole('portrait'),
    polaroidSrc: byRole('polaroid')[0],
    archiveSrc: byRole('archive')[0],
    cardSrc: byRole('card')[0],
    theme: themeFromScript(plan.title, plan.title),
  };
}


