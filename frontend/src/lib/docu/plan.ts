import type { Script } from '@/types';
import { researchNicheId } from '@/lib/research-niche';
import { narrationOf } from '@/lib/synchronized-timeline';
import { beatLabel } from '@/lib/archival-film';
import { FILMS, type Film, type MapTheme } from '@/lib/docu/films';
import type { MapPhase } from '@/lib/docu/beats';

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
  const line = beat.replace(/\s+/g, ' ').trim().slice(0, 240);
  const ban = `Show only this moment from "${title}". No map, no arrows, no letters, no watermark, no unrelated scene.`;
  if (role === 'portrait') return `Archival photograph of the person in this script moment, full body, plain dark background. ${ban} Script: "${line}"`;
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

const PLACES: { names: string[]; id: string; lon: number; lat: number; code?: string; label: string }[] = [
  { names: ['germany', 'german', 'prussia', 'berlin'], id: '276', lon: 13.4, lat: 52.5, code: 'DE', label: 'Germany' },
  { names: ['france', 'french', 'paris'], id: '250', lon: 2.3, lat: 46.6, code: 'FR', label: 'France' },
  { names: ['britain', 'british', 'england', 'london'], id: '826', lon: -1.5, lat: 52.5, code: 'UK', label: 'Britain' },
  { names: ['austria', 'vienna'], id: '040', lon: 14.5, lat: 47.5, code: 'AT', label: 'Austria' },
  { names: ['russia', 'russian', 'moscow'], id: '643', lon: 37.6, lat: 55.7, code: 'RU', label: 'Russia' },
  { names: ['italy', 'italian', 'rome'], id: '380', lon: 12.5, lat: 42.5, label: 'Italy' },
  { names: ['ottoman', 'turkey', 'istanbul', 'constantinople'], id: '792', lon: 35, lat: 39, code: 'OT', label: 'Ottoman' },
  { names: ['spain', 'spanish', 'madrid'], id: '724', lon: -3.7, lat: 40.4, label: 'Spain' },
  { names: ['poland', 'polish', 'warsaw'], id: '616', lon: 19.4, lat: 52.1, label: 'Poland' },
  { names: ['serbia', 'belgrade', 'sarajevo', 'bosnia'], id: '688', lon: 20.4, lat: 44.8, label: 'Balkans' },
  { names: ['greece', 'greek', 'athens'], id: '300', lon: 23.7, lat: 38.2, label: 'Greece' },
  { names: ['egypt', 'egyptian', 'cairo'], id: '818', lon: 31.2, lat: 26.8, label: 'Egypt' },
  { names: ['china', 'chinese', 'beijing'], id: '156', lon: 104, lat: 35, label: 'China' },
  { names: ['japan', 'japanese', 'tokyo'], id: '392', lon: 138, lat: 36, label: 'Japan' },
  { names: ['india', 'indian', 'delhi'], id: '356', lon: 79, lat: 22, label: 'India' },
  { names: ['persia', 'iran'], id: '364', lon: 53, lat: 32, label: 'Persia' },
  { names: ['mongolia', 'mongol'], id: '496', lon: 103, lat: 47, label: 'Mongolia' },
  { names: ['america', 'united states', 'usa'], id: '840', lon: -98, lat: 39, label: 'America' },
  { names: ['mexico'], id: '484', lon: -102, lat: 23, label: 'Mexico' },
  { names: ['brazil'], id: '076', lon: -52, lat: -10, label: 'Brazil' },
];

function placesIn(text: string) {
  const lower = text.toLowerCase();
  const found: typeof PLACES = [];
  for (const place of PLACES) {
    if (place.names.some((name) => lower.includes(name)) && !found.some((item) => item.id === place.id)) found.push(place);
  }
  return found;
}

function focusFor(points: { lon: number; lat: number }[]): [number, number, number, number] {
  if (points.length < 1) return [-130, -40, 150, 65];
  const lons = points.map((p) => p.lon);
  const lats = points.map((p) => p.lat);
  const span = Math.max(18, Math.max(...lons) - Math.min(...lons), Math.max(...lats) - Math.min(...lats));
  const pad = span * 0.45;
  return [
    Math.max(-170, Math.min(...lons) - pad),
    Math.max(-55, Math.min(...lats) - pad),
    Math.min(180, Math.max(...lons) + pad),
    Math.min(75, Math.max(...lats) + pad),
  ];
}

/** Map colours, arrow and pin come from the script. The WWI template is not reused. */
export function themeFromScript(text: string, title: string): MapTheme {
  const found = placesIn(text);
  const year = text.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/)?.[0] ?? '';
  const blank: MapTheme = {
    ochre: [], terra: [], blood: [], flags: [],
    lineA: [], lineB: [], front: [],
    pin: [10, 48], markA: [10, 48], markB: [10, 48], labelA: [10, 48], labelB: [10, 48],
    lineALabel: '', lineBLabel: '', pinLabel: (year || title).slice(0, 28),
    lossA: '', lossB: '', treatyKicker: '', treatyTitle: title.slice(0, 32), treatyLine: '',
    focus: [-130, -40, 150, 65],
  };
  if (!found.length) return blank;
  const mid = Math.ceil(found.length / 2);
  const a = found[0]!;
  const b = found[1];
  return {
    ...blank,
    ochre: found.slice(0, mid).map((p) => p.id),
    terra: found.slice(mid).map((p) => p.id),
    flags: found.flatMap((p) => (p.code ? [{ id: p.id, code: p.code }] : [])).slice(0, 5),
    lineA: b ? [[a.lon, a.lat], [b.lon, b.lat]] : [],
    lineB: [],
    front: found.slice(0, 4).map((p) => [p.lon, p.lat]),
    pin: [a.lon, a.lat],
    markA: [a.lon, a.lat],
    markB: [b?.lon ?? a.lon, b?.lat ?? a.lat],
    labelA: [a.lon, a.lat],
    labelB: [b?.lon ?? a.lon, b?.lat ?? a.lat],
    lineALabel: a.label,
    lineBLabel: b?.label ?? '',
    pinLabel: (year || a.label).slice(0, 28),
    treatyLine: found.map((p) => p.label).slice(0, 3).join(' · '),
    focus: focusFor(found),
  };
}

export function historyTheme(title: string, date?: string, scriptText = ''): MapTheme {
  return themeFromScript(`${title} ${date ?? ''} ${scriptText}`, title);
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
  const theme = themeFromScript(`${title} ${frames.map((frame) => frame.voiceText ?? '').join(' ')}`, title);
  const taggedMap = frames.findIndex((frame) => visualRole(frame.prompt) === 'map');
  const mapIndex = taggedMap >= 0 ? taggedMap : Math.min(1, Math.max(0, frames.length - 1));
  let photoCursor = 0;
  let lastScene = Number.NaN;
  return frames.map((frame, index) => {
    const role = visualRole(frame.prompt);
    const startsChapter = frame.sceneNum !== lastScene;
    if (startsChapter) lastScene = frame.sceneNum;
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
        chapterCard: { eyebrow: date || title.slice(0, 28), title: (frame.voiceText || title).slice(0, 72), ...(date ? { date } : {}) },
        transition: 'ink-flash' as const,
      } : {}),
      ...(role === 'polaroid' && frame.src && !codedMap ? { polaroid: { caption: (date || title).slice(0, 42), side: (index % 2 === 0 ? 'left' : 'right') as 'left' | 'right' } } : {}),
      ...(portraitLayers ? { portraitLayers } : {}),
      ...(role === 'card' && frame.src && !codedMap ? { card: { src: frame.src, side: (index % 2 === 0 ? 'right' : 'left') as 'left' | 'right', style: 'light' as const } } : {}),
      ...(codedMap ? { historyMapPhase: 'fill' as const, historyTheme: theme } : {}),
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

