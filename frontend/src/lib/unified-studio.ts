import type { AIAnalysisResponse, ImageGenerationResponse, ResearchResult, Script, Thumbnail, VideoIdea, VideoIdeasResponse, VoiceoverPart, VoiceoverResponse, VoiceSettings } from '@/types';
import type { CinematicCardSelection } from './cinematic-card';
import type { FlowItem, FlowMedia } from './flow-extension';
import { researchNicheLabel } from './research-niche';

/** A studio work item is independent of the existing pipeline and its media. */
export interface StudioWork {
  id: string;
  updatedAt: number;
  niche: string;
  durationMinutes: number;
  secondsPerShot: number;
  voice: VoiceSettings;
  style: string;
  vaultThesis?: string;
  vaultSources?: string;
  research?: ResearchResult;
  researchProvider?: 'niche' | 'channel' | 'mcp' | 'mcp-niche';
  marketEvidence?: { days: number; publishedAfter: string; publishedBefore: string; channelCount: number; averageChannelViews: number; topicQuery?: string; topicVideos?: NonNullable<ResearchResult['videos']> };
  analysis?: AIAnalysisResponse;
  ideas?: VideoIdeasResponse;
  idea?: VideoIdea;
  script?: Script;
  audioParts: VoiceoverPart[];
  voiceover?: VoiceoverResponse;
  prompts?: FlowItem[];
  media: FlowMedia[];
  image?: ImageGenerationResponse;
  /** Archival film VFX on the montage; undefined = niche default (on except 2D animation). */
  filmLook?: boolean;
  /** Word-level voice sync with in-browser Whisper; undefined = on. */
  wordSync?: boolean;
  /** Veo clips for the first ~40 s (data: URLs), in order. */
  introClips?: Array<{ src: string; durationSec: number }>;
  thumbnail?: Thumbnail;
  thumbnailVersions?: Thumbnail[];
  thumbnailImageSource?: string;
  /** Persisted before submitting the thumbnail to Flow. */
  thumbnailFlowStarted?: boolean;
  /** 1-based timeline positions, reset when the image order changes. */
  motionFrames?: number[];
  /** User-selected floating image cards; reset if the image order changes. */
  cinematicCards?: CinematicCardSelection[];
  /** Persisted before starting Flow: interrupted/ambiguous runs cannot be replayed. */
  flowStarted: boolean;
}

/** Old saved works predate the provider field; infer their original route. */
export function studioResearchProvider(work: StudioWork): 'niche' | 'channel' | 'mcp' | 'mcp-niche' | null {
  if (!work.research) return null;
  return work.researchProvider ?? (work.research.source === 'channel' ? 'channel' : 'niche');
}

const DB = 'nurauto-unified-studio';
const STORE = 'works';
const META = 'work-meta';
export type StudioWorkSummary = { id: string; updatedAt: number; label: string; images: number };
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
      if (!req.result.objectStoreNames.contains(META)) req.result.createObjectStore(META, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Brauzer xotirasi ochilmadi.'));
    req.onblocked = () => reject(new Error('Brauzer xotirasi band.'));
  });
}

export async function saveStudioWork(work: StudioWork): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE, META], 'readwrite');
      tx.objectStore(STORE).put(work);
      tx.objectStore(META).put({ id: work.id, updatedAt: work.updatedAt, label: work.idea?.title || researchNicheLabel(work.niche), images: work.image?.totalImages ?? 0 } satisfies StudioWorkSummary);
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Loyihani saqlab bo‘lmadi.'));
    });
  } finally { db.close(); }
}

/** Atomic insert-only restore: never replace a work another tab just created. */
export async function restoreStudioWorkIfMissing(work: StudioWork): Promise<boolean> {
  const db = await openDB();
  try {
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction([STORE, META], 'readwrite');
      const works = tx.objectStore(STORE), check = works.getKey(work.id);
      let inserted = false;
      check.onsuccess = () => {
        if (check.result !== undefined) return;
        works.add(work);
        tx.objectStore(META).add({ id:work.id, updatedAt:work.updatedAt, label:work.idea?.title || researchNicheLabel(work.niche), images:work.image?.totalImages ?? 0 } satisfies StudioWorkSummary);
        inserted = true;
      };
      tx.oncomplete = () => resolve(inserted);
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Ishni tiklashda xatolik.'));
    });
  } finally { db.close(); }
}

export async function listStudioWorks(): Promise<StudioWorkSummary[]> {
  const db = await openDB();
  try {
    const works = await new Promise<StudioWorkSummary[]>((resolve, reject) => {
      const req = db.transaction(META, 'readonly').objectStore(META).getAll();
      req.onsuccess = () => resolve(req.result as StudioWorkSummary[]);
      req.onerror = () => reject(req.error ?? new Error('Loyihalarni o‘qib bo‘lmadi.'));
    });
    return works.sort((a, b) => b.updatedAt - a.updatedAt);
  } finally { db.close(); }
}

export async function loadStudioWork(id: string): Promise<StudioWork | null> {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
      req.onsuccess = () => resolve((req.result as StudioWork | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Loyiha o‘qilmadi.'));
    });
  } finally { db.close(); }
}

export function newStudioWork(id: string, voice: VoiceSettings, style: string): StudioWork {
  return { id, updatedAt: Date.now(), niche: 'entire_history', durationMinutes: 5, secondsPerShot: 3.5, voice, style, audioParts: [], media: [], flowStarted: false };
}

/** Do not accidentally open a different work when a transfer ID cannot be found. */
export function resolveStudioWorkId(works: StudioWorkSummary[], requested: string | null): string | undefined {
  if (requested && !works.some(item => item.id === requested)) throw new Error('O‘tkazilgan ish bu brauzerda topilmadi.');
  return requested || works[0]?.id;
}

/** Creates a separate work without changing any saved project. */
export function studioWorkFromMarket(id: string, voice: VoiceSettings, style: string, niche: string, research: ResearchResult, analysis: AIAnalysisResponse | undefined, idea: VideoIdea | undefined, evidence: NonNullable<StudioWork['marketEvidence']>, ideas?: VideoIdeasResponse): StudioWork {
  return { ...newStudioWork(id, voice, style), ...(niche === 'vault_verse' ? { durationMinutes: 10, secondsPerShot: 7 } : {}), niche, research, researchProvider: 'mcp-niche', ...(analysis ? { analysis } : {}), ...(ideas ? { ideas } : {}), ...(idea ? { idea } : {}), marketEvidence: evidence };
}

/** Calculate prompt durations from actual separately encoded voice chunks. */
export async function scriptWithMeasuredAudio(script: Script, voice: VoiceoverResponse, resolveAudio: (url: string) => string, measure: (url: string) => Promise<number>): Promise<Script> {
  const structure = [];
  for (const part of script.structure) {
    const audio = voice.parts.find((v) => v.part === part.part);
    const narration = (part.audio || part.content || '').trim();
    if (!audio?.audioUrl || audio.text.trim() !== narration) throw new Error(`${part.part}-qism ovozi ssenariyga mos emas.`);
    if ((audio.chunks ?? 1) > 1 && !audio.audioChunks?.length) throw new Error(`${part.part}-qism ovoz bo‘laklari mavjud emas.`);
    let seconds = 0;
    for (const src of audio.audioChunks?.length ? audio.audioChunks : [audio.audioUrl]) {
      const length = await measure(resolveAudio(src));
      if (!Number.isFinite(length) || length <= 0) throw new Error(`${part.part}-qism ovozining davomiyligi noma’lum.`);
      seconds += length;
    }
    structure.push({ ...part, durationSeconds: seconds });
  }
  return { ...script, structure };
}
