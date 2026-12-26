import { applyBeatLabels } from './archival-film';

export interface DocumentaryChapterCard {
  eyebrow: string;
  title: string;
  date?: string;
}
export interface DocumentaryMapOverlay {
  title: string;
  routeLabel: string;
  from?: { x: number; y: number; label: string };
  to?: { x: number; y: number; label: string };
  /** Verified [longitude, latitude] points, in GeoJSON order. */
  coordinates?: Array<[number, number]>;
  /** Geographic bounds of the exact map plate used under this overlay. */
  bounds?: { west: number; south: number; east: number; north: number };
  /** Optional provenance displayed on the map. */
  sourceNote?: string;
}
export interface DocumentaryPolaroid {
  caption: string;
  side: 'left' | 'right';
}
export interface DocumentaryPortraitLayer {
  src: string;
  name?: string;
  x?: number;
  width?: number;
  delaySec?: number;
}
export interface HistoryDocumentaryFrame {
  num: number;
  prompt: string;
  src?: string | null;
  startSec: number;
  durationSec: number;
  sceneNum: number;
  act?: string;
  voiceText?: string;
  look?: 'archival-film' | 'explainer';
  label?: string;
  chapterCard?: DocumentaryChapterCard;
  mapOverlay?: DocumentaryMapOverlay;
  polaroid?: DocumentaryPolaroid;
  portraitLayers?: DocumentaryPortraitLayer[];
  transition?: 'ink-flash' | 'cut' | 'dissolve';
}

const MAP_PROMPT = /\b(map|maps|map of|historical map|campaign map|battle map|frontline|front line|territorial map|border map)\b/i;
const PORTRAIT_PROMPT = /\b(portrait|archival photograph|historical photograph|historic photo|historical figure|monarch|diplomat|general|leader)\b/i;

function cleanAct(value: string | undefined, fallback: string): string {
  return (value ?? '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || fallback;
}

/**
 * Applies the opt-in archival historical-documentary preset.
 * Routes without grounded map coordinates are deliberately labelled schematic.
 */
export function applyHistoryDocumentaryPreset<T extends HistoryDocumentaryFrame>(
  frames: T[],
  videoTitle?: string,
): Array<T & {
  look: 'archival-film';
  chapterCard?: DocumentaryChapterCard;
  mapOverlay?: DocumentaryMapOverlay;
  polaroid?: DocumentaryPolaroid;
  transition?: 'ink-flash' | 'cut' | 'dissolve';
  label?: string;
}> {
  let previousAct: string | undefined;
  let chapter = 0;
  const decorated = frames.map((frame, index) => {
    const act = cleanAct(frame.act, index === 0 ? 'Opening' : 'Chapter ' + (chapter + 1));
    const startsChapter = index === 0 || act !== previousAct;
    previousAct = act;
    let chapterCard: DocumentaryChapterCard | undefined;
    if (startsChapter) {
      chapter += index === 0 ? 0 : 1;
      chapterCard = index === 0
        ? { eyebrow: 'A HISTORICAL DOCUMENTARY', title: (videoTitle || act || 'HISTORICAL DOCUMENTARY').trim() }
        : { eyebrow: 'CHAPTER ' + String(chapter).padStart(2, '0'), title: act };
    }
    const isMap = MAP_PROMPT.test(frame.prompt);
    const isPortrait = PORTRAIT_PROMPT.test(frame.prompt) && Boolean(frame.src);
    return {
      ...frame,
      look: 'archival-film' as const,
      ...(chapterCard ? { chapterCard } : {}),
      ...(isMap ? {
        // Preserve route metadata supplied by a verified scene-analysis step.
        // Without geographic coordinates, the renderer clearly labels the route schematic.
        mapOverlay: frame.mapOverlay ?? {
          title: 'HISTORICAL MAP',
          routeLabel: 'SCHEMATIC — NOT TO SCALE',
          from: { x: 22, y: 70, label: 'ORIGIN' },
          to: { x: 77, y: 37, label: 'ADVANCE' },
        },
      } : frame.mapOverlay ? { mapOverlay: frame.mapOverlay } : {}),
      ...(isPortrait ? {
        polaroid: { caption: 'ARCHIVAL PHOTOGRAPH', side: index % 2 === 0 ? 'left' as const : 'right' as const },
      } : {}),
      ...(startsChapter ? { transition: 'ink-flash' as const } : {}),
    };
  });
  return applyBeatLabels(decorated) as typeof decorated;
}
