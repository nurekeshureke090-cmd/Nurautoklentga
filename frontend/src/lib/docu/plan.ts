import type { Script } from '@/types';
import { researchNicheId } from '@/lib/research-niche';
import { narrationOf } from '@/lib/synchronized-timeline';
import { beatLabel } from '@/lib/archival-film';
import { FILMS, type Film, type MapTheme } from '@/lib/docu/films';
import type { MapPhase } from '@/lib/docu/beats';

export const PLAN_KEY = 'nurauto_docu_plan';

export type SlotRole = 'chapter' | 'map' | 'archive' | 'portrait' | 'polaroid' | 'card';

const VISUAL_ROLES = ['archive', 'portrait', 'polaroid', 'archive', 'card'] as const;
export type VisualRole = (typeof VISUAL_ROLES)[number];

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
export function splitBeats(text: string, targetWords = 80): string[] {
  const words = text.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (!words.length) return [];
  const groups = Math.min(12, Math.max(1, Math.ceil(words.length / targetWords)));
  const size = Math.ceil(words.length / groups);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += size) out.push(words.slice(i, i + size).join(' '));
  return out;
}

function promptFor(role: VisualRole, title: string, beat: string): string {
  const line = (beat.split(/[.!?]/)[0] ?? title).replace(/\s+/g, ' ').slice(0, 90);
  const ban = 'Real colour photograph only. No map, no arrows, no diagram, no letters, no caption, no watermark.';
  if (role === 'portrait') return `Full-body archival photograph of one historical person, standing, plain dark background. ${ban} Story: "${title}". Subject: ${line}`;
  if (role === 'polaroid') return `Close archival photograph of one person or object, plain background. ${ban} Story: "${title}". Subject: ${line}`;
  if (role === 'card') return `Archival photograph of one object: a ship, document, weapon or building, 16:9. ${ban} Story: "${title}". Subject: ${line}`;
  return `Wide 16:9 archival photograph of a real place or event, era-accurate. ${ban} Story: "${title}". Subject: ${line}`;
}

export type HistoryFlowItem = { id: string; prompt: string; mode: 'image'; beatText: string };

/**
 * Shot plan for a history documentary. Each prompt names where the picture goes
 * (archive, portrait, polaroid, map, card) and the narration beat it must match.
 */
export function historyFlowItems(script: Script): HistoryFlowItem[] {
  const title = script.title.trim() || 'History documentary';
  const items: HistoryFlowItem[] = [];
  let roleIndex = 0;
  for (const part of script.structure) {
    const beats = splitBeats(narrationOf(part));
    beats.forEach((beat, shot) => {
      const role = VISUAL_ROLES[roleIndex % VISUAL_ROLES.length]!;
      roleIndex += 1;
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

export function historyTheme(title: string, date?: string): MapTheme {
  const base = FILMS[0]!.theme;
  const label = date || title;
  return {
    ...base,
    lineALabel: 'ADVANCE',
    lineBLabel: 'FRONT',
    pinLabel: label.slice(0, 32),
    lossA: '',
    lossB: '',
    treatyKicker: date ? 'ARCHIVE' : '',
    treatyTitle: title.slice(0, 32),
    treatyLine: label.slice(0, 42),
  };
}

type MontageInput = {
  prompt: string;
  src?: string | null;
  voiceText?: string;
  sceneNum: number;
};

/** Place each generated image into the competitor montage recipe named in its prompt. */
export function applyCompetitorMontage<T extends MontageInput>(frames: T[], title: string): Array<T & {
  look: 'archival-film';
  chapterCard?: { eyebrow: string; title: string; date?: string };
  polaroid?: { caption: string; side: 'left' | 'right' };
  portraitLayers?: Array<{ src: string; name?: string; x?: number; width?: number; delaySec?: number }>;
  card?: { src: string; side: 'left' | 'right'; style: 'light' };
  historyMapPhase?: MapPhase;
  historyTheme?: MapTheme;
  transition?: 'ink-flash';
  label?: string;
}> {
  const photos = frames.filter((frame) => visualRole(frame.prompt) !== 'map' && frame.src);
  const taggedMap = frames.findIndex((frame) => visualRole(frame.prompt) === 'map');
  const mapIndex = taggedMap >= 0 ? taggedMap : Math.min(1, Math.max(0, frames.length - 1));
  let photoCursor = 0;
  let lastScene = Number.NaN;
  let chapter = 0;
  return frames.map((frame, index) => {
    const role = visualRole(frame.prompt);
    const startsChapter = frame.sceneNum !== lastScene;
    if (startsChapter) {
      chapter += 1;
      lastScene = frame.sceneNum;
    }
    const date = beatLabel(frame.voiceText);
    const codedMap = index === mapIndex;
    const photo = role === 'map' && !codedMap ? photos[photoCursor++ % Math.max(1, photos.length)] : undefined;
    const portraitLayers = role === 'portrait' && frame.src && !codedMap
      ? [{ src: frame.src, x: 18, width: 42, delaySec: 0 }]
      : undefined;
    return {
      ...frame,
      ...(photo?.src ? { src: photo.src } : {}),
      ...(codedMap ? { src: null } : {}),
      look: 'archival-film' as const,
      ...(date ? { label: date } : {}),
      ...(startsChapter && !codedMap ? {
        chapterCard: { eyebrow: chapter === 1 ? 'A HISTORICAL DOCUMENTARY' : `CHAPTER ${String(chapter).padStart(2, '0')}`, title: chapter === 1 ? title : (frame.voiceText || title).slice(0, 72), ...(date ? { date } : {}) },
        transition: 'ink-flash' as const,
      } : {}),
      ...(role === 'polaroid' && frame.src && !codedMap ? { polaroid: { caption: (date || title).slice(0, 42), side: (index % 2 === 0 ? 'left' : 'right') as 'left' | 'right' } } : {}),
      ...(portraitLayers ? { portraitLayers } : {}),
      ...(role === 'card' && frame.src && !codedMap ? { card: { src: frame.src, side: (index % 2 === 0 ? 'right' : 'left') as 'left' | 'right', style: 'light' as const } } : {}),
      ...(codedMap ? { historyMapPhase: 'fill' as const, historyTheme: historyTheme(title, date) } : {}),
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
  const portrait = () => promptFor('portrait', title, title);
  const archive = (what: string) => promptFor('archive', title, what);
  const slots: DocuSlot[] = [
    { id: 'flash', role: 'chapter', sec: 0.9, caption: 'Ink flash', title, sub: start || 'A historical documentary' },
    { id: 'polaroid', role: 'polaroid', sec: 7.2, caption: 'Arxiv karta', date: start, prompt: promptFor('polaroid', title, 'the decisive person or object') },
    ...Array.from({ length: 5 }, (_, i) => ({
      id: `portrait-${i + 1}`,
      role: 'portrait' as const,
      sec: i === 0 ? 8 : 0,
      caption: '2.5D kesim',
      prompt: portrait(),
    })),
    { id: 'chapter', role: 'chapter', sec: 4.4, title: 'Chapter 1', sub: title, caption: 'Bob sarlavhasi' },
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
    portraits: byRole('portrait').length ? byRole('portrait') : base.portraits,
    polaroidSrc: byRole('polaroid')[0],
    archiveSrc: byRole('archive')[0],
    cardSrc: byRole('card')[0],
    theme: historyTheme(plan.title, date),
  };
}

