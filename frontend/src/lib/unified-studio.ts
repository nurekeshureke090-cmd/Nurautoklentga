import type { AIAnalysisResponse, ImageGenerationResponse, ResearchResult, Script, Thumbnail, VideoIdea, VideoIdeasResponse, VoiceoverPart, VoiceoverResponse, VoiceSettings } from '@/types';
import type { CinematicCardSelection } from './cinematic-card';
import type { StickSelection, StudioSfxCue, StudioMotionClip } from './studio-effects';
import { STICKMAN_FLOW_STYLE, type FlowItem, type FlowMedia } from './flow-extension';
import { researchNicheLabel } from './research-niche';
import { narrationQualityIssues } from './sectioned-script';
import { historyNarrationIssues } from './docu/history-narration';
import { readStudioRecord, writeStudioRecord } from './studio-records';
import type { StudioVisualMode } from './studio-visual-mode';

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
  /** User-provided source notes, not independently verified. */
  vaultEvidence?: string;
  /** Exact narration the user reviewed before initiating TTS. */
  voiceReviewSignature?: string;
  /** Completed sections survive interruption; never automatically replay an in-flight call. */
  scriptDraft?: { signature: string; sections: Script[] };
  /** Snapshot selected for this work; retained across resumptions. */
  scriptWikipedia?: import('./wikipedia-sources').WikipediaSnapshot;
  measuredVoiceSeconds?: number;
  research?: ResearchResult;
  researchProvider?: 'niche' | 'channel' | 'mcp' | 'mcp-niche' | 'manual';
  marketEvidence?: { days: number; publishedAfter: string; publishedBefore: string; channelCount: number; averageChannelViews: number; topicQuery?: string; topicVideos?: NonNullable<ResearchResult['videos']> };
  topicSearch?: { query: string; videos: NonNullable<ResearchResult['videos']>; error?: string };
  analysis?: AIAnalysisResponse;
  ideas?: VideoIdeasResponse;
  idea?: VideoIdea;
  /** Distinguishes a user-entered title from an AI recommendation. */
  ideaOrigin?: 'manual';
  script?: Script;
  audioParts: VoiceoverPart[];
  voiceover?: VoiceoverResponse;
  /** Absent on older works: preserve their existing image workflow. */
  visualMode?: StudioVisualMode;
  prompts?: FlowItem[];
  media: FlowMedia[];
  image?: ImageGenerationResponse;
  /** Archival film VFX on the montage; undefined = niche default (on except 2D animation). */
  filmLook?: boolean;
  /** Word-level voice sync with in-browser Whisper; undefined = on. */
  wordSync?: boolean;
  /** Veo clips for the first ~40 s (data: URLs), in order. */
  introClips?: Array<{ src: string; durationSec: number }>;
  /** Optional user-specified subject for new thumbnail concepts; old media stays unchanged. */
  thumbnailSubject?: string;
  /** New image prompts only; never changes or regenerates existing artwork. */
  thumbnailVisualStyle?: 'standard' | 'cinematic-horror';
  thumbnailHorrorText?: boolean;
  thumbnail?: Thumbnail;
  thumbnailVersions?: Thumbnail[];
  thumbnailImageSource?: string;
  /** Persisted before submitting the thumbnail to Flow. */
  thumbnailFlowStarted?: boolean;
  /** 1-based timeline positions, reset when the image order changes. */
  motionFrames?: number[];
  /** User-selected overlays and cues; originals and narration are never modified. */
  stickFigures?: StickSelection[];
  motionClips?: StudioMotionClip[];
  soundEffects?: StudioSfxCue[];
  /** User-selected floating image cards; reset if the image order changes. */
  cinematicCards?: CinematicCardSelection[];
  /** Persisted before starting Flow: interrupted/ambiguous runs cannot be replayed. */
  flowStarted: boolean;
}

/** Old saved works predate the provider field; infer their original route. */
export function studioResearchProvider(work: StudioWork): 'niche' | 'channel' | 'mcp' | 'mcp-niche' | 'manual' | null {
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
      const store = tx.objectStore(STORE);
      const prior = store.get(work.id);
      prior.onsuccess = () => { try { writeStudioRecord(store, work, prior.result); } catch (error) { reject(error); tx.abort(); } };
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
        try { writeStudioRecord(works, work); } catch (error) { reject(error); tx.abort(); return; }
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
    return await readStudioRecord<StudioWork>(db.transaction(STORE, 'readonly').objectStore(STORE), id);
  } finally { db.close(); }
}

export function newStudioWork(id: string, voice: VoiceSettings, style: string): StudioWork {
  return { id, updatedAt: Date.now(), niche: 'entire_history', durationMinutes: 5, secondsPerShot: 3.5, voice, style, audioParts: [], media: [], visualMode: 'images', flowStarted: false };
}

/** Explicitly create a separate image-generation work: never modify the original or send Flow. */
export function studioWorkForStickmanImages(work: StudioWork, id: string): StudioWork {
  if (!id || id === work.id || !work.script || !work.voiceover || !work.prompts?.length) throw new Error('Ssenariy, ovoz yoki kadr rejasi topilmadi.');
  return {
    ...work, id, updatedAt: Date.now(), style: STICKMAN_FLOW_STYLE,
    prompts: work.prompts.map(p => ({ ...p, prompt: p.prompt.replace('Illustrate one clear historical subject or action from this narration, with historically plausible setting:', 'Illustrate one clear subject or action from this narration, in a setting appropriate to its people, place and time:') })),
    media: [], image: undefined, flowStarted: false,
    introClips: undefined, motionFrames: undefined, cinematicCards: undefined, stickFigures: undefined, motionClips: undefined, soundEffects: undefined,
    thumbnail: undefined, thumbnailVersions: undefined, thumbnailImageSource: undefined, thumbnailFlowStarted: undefined,
  };
}

/** Start clean narration from a saved script without changing the original work or reusing its audio. */
export function studioWorkForNewVoice(work: StudioWork, id: string): StudioWork {
  if (!work.script) throw new Error('Ssenariy topilmadi.');
  return {
    ...newStudioWork(id, work.voice, work.style),
    niche: work.niche, durationMinutes: work.durationMinutes, secondsPerShot: work.secondsPerShot,
    vaultThesis: work.vaultThesis, vaultSources: work.vaultSources, vaultEvidence: work.vaultEvidence,
    research: work.research, researchProvider: work.researchProvider, marketEvidence: work.marketEvidence, topicSearch: work.topicSearch,
    analysis: work.analysis, ideas: work.ideas, idea: work.idea, ideaOrigin: work.ideaOrigin, script: work.script, scriptWikipedia: work.scriptWikipedia,
    filmLook: work.filmLook, wordSync: work.wordSync,
  };
}

/** Preserve the original while starting a fresh factual script using the same idea and research. */
export function studioWorkForNewScript(work: StudioWork, id: string): StudioWork {
  if (!work.idea || !work.research || !work.analysis) throw new Error('G‘oya va tadqiqot topilmadi.');
  return {
    ...newStudioWork(id, work.voice, work.style),
    niche: work.niche, durationMinutes: work.durationMinutes, secondsPerShot: work.secondsPerShot,
    vaultThesis: work.vaultThesis, vaultSources: work.vaultSources, vaultEvidence: work.vaultEvidence,
    research: work.research, researchProvider: work.researchProvider, marketEvidence: work.marketEvidence, topicSearch: work.topicSearch,
    analysis: work.analysis, ideas: work.ideas, idea: work.idea, ideaOrigin: work.ideaOrigin,
    filmLook: work.filmLook, wordSync: work.wordSync,
  };
}

/** Warnings are simple checks, not evidence verification or a guarantee of relevance. */
export function scriptReviewWarnings(work: Pick<StudioWork, 'script' | 'idea' | 'durationMinutes' | 'niche'>): string[] {
  const script = work.script;
  if (!script) return [];
  const warnings: string[] = [];
  const narration = script.structure.map(part => part.audio || part.content || '').join(' ');
  warnings.push(...narrationQualityIssues(narration));
  if (['entire_history','history','war_stories'].includes(work.niche)) warnings.push(...historyNarrationIssues(narration));
  const words = narration.trim().split(/\s+/).filter(Boolean).length;
  const wpm = script.metadata.estimatedWordsPerMinute || (work.niche === 'vault_verse' ? 120 : 156);
  if (work.durationMinutes > 0 && words < work.durationMinutes * wpm * 0.9) {
    warnings.push(`Matn ${words} so‘z: tanlangan ${work.durationMinutes} daqiqaga nisbatan qisqa (taxminan ${Math.round(words / wpm * 10) / 10} daqiqa).`);
  }
  if (work.durationMinutes > 0 && words > work.durationMinutes * wpm * 1.1) {
    warnings.push(`Matn ${words} so‘z: tanlangan ${work.durationMinutes} daqiqaga nisbatan uzun (taxminan ${Math.round(words / wpm * 10) / 10} daqiqa).`);
  }
  if (/\b(?:what date,? place|what (?:date|place|specific detail).{0,100}(?:focus|next|want)|as an ai|i (?:cannot|can't) provide|please (?:provide|give|specify))\b/i.test(narration)) {
    warnings.push('Ssenariyda AI savoli yoki ko‘rsatmasi bo‘lishi mumkin. Ovozdan oldin matnni tekshiring.');
  }
  const title = (work.idea?.title ?? script.title).toLowerCase();
  const generic = new Set(['the','and','for','with','from','what','when','where','that','this','into','about','story','scandal','minutes','minute','changed','history','secrets','secret','behind','case','video','real','true','why','how','was','were','are','will','you','your','which']);
  const keyWords = (title.match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => w.length >= 4 && !/^\d+$/.test(w) && !generic.has(w));
  if (keyWords.length && !keyWords.some(word => narration.toLowerCase().includes(word))) {
    warnings.push('Sarlavhadagi asosiy so‘zlar matnda topilmadi. Mavzuga mosligini qo‘lda tekshiring.');
  }
  return warnings;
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
