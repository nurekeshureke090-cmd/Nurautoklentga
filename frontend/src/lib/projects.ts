// Loyihalar tizimi — ShumTube uslubi (grid + filtr + qidiruv)
// Pipeline ma'lumotlari sessionStorage'da qoladi; bu yerda loyiha metadatasi
// va pipeline snapshot localStorage'da saqlanadi.

export type ProjectFormat = '16:9' | '9:16' | '1:1' | '4:5';
export type ProjectStatus = 'plan' | 'progress' | 'ready' | 'published';

export interface Project {
  id: string;
  title: string;
  topic: string;
  scriptText: string;
  detectedLanguage: string;
  format: ProjectFormat;
  genre: string;
  styles: string[];
  customStyle: string;
  characterId: string | null;
  totalScenes: number;
  doneScenes: number;
  status: ProjectStatus;
  createdAt: number;
  updatedAt: number;
  pipelineSnapshot: Record<string, unknown> | null;
}

const LS_KEY = 'nurauto_projects_v1';

export function loadProjects(): Project[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: Project[]) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(projects));
  } catch {}
}

export function createProject(input: {
  title: string;
  topic: string;
  scriptText: string;
  detectedLanguage: string;
  format: ProjectFormat;
  genre: string;
  styles: string[];
  customStyle: string;
  characterId: string | null;
}): Project {
  const now = Date.now();
  const scenes = splitIntoScenes(input.scriptText);
  return {
    id: `proj-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: input.title,
    topic: input.topic,
    scriptText: input.scriptText,
    detectedLanguage: input.detectedLanguage,
    format: input.format,
    genre: input.genre,
    styles: input.styles,
    customStyle: input.customStyle,
    characterId: input.characterId,
    totalScenes: scenes.length,
    doneScenes: 0,
    status: 'plan',
    createdAt: now,
    updatedAt: now,
    pipelineSnapshot: null,
  };
}

/** Matnni ma'no bo'yicha sahnalarga bo'lish (Hook → Akt1 → Akt2 → Akt3) */
export function splitIntoScenes(text: string): Array<{ act: string; text: string }> {
  const paragraphs = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const source = paragraphs.length > 1 ? paragraphs : text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  if (source.length === 0) return [];
  const scenes: Array<{ act: string; text: string }> = [];
  source.forEach((chunk, i) => {
    let act = 'Akt 1';
    if (i === 0) act = 'Hook';
    else if (i === source.length - 1 && source.length > 2) act = 'Akt 3';
    else if (i > source.length / 2) act = 'Akt 2';
    scenes.push({ act, text: chunk });
  });
  return scenes;
}

/** Tilni avtomatik aniqlash (lotin/kirill/arab yozuvlari bo'yicha) */
export function detectLanguage(text: string): string {
  const sample = text.slice(0, 2000);
  const cyrillic = (sample.match(/[Ѐ-џ]/g) ?? []).length;
  const arabic = (sample.match(/[؀-ۿ]/g) ?? []).length;
  const latin = (sample.match(/[A-Za-z]/g) ?? []).length;
  if (cyrillic > latin * 0.3 && cyrillic > 20) return "o'zbekcha (kirill)";
  if (arabic > 20) return 'arabcha';
  if (latin > 20) {
    const uzMarkers = (sample.match(/\b(va|bu|uning|uchun|bilan|ham|qanday|nima|ular|siz)\b/gi) ?? []).length;
    const ruMarkers = (sample.match(/\b(и|в|не|что|это|как|для|они|вы)\b/gi) ?? []).length;
    const enMarkers = (sample.match(/\b(the|and|is|are|was|were|this|that|with|for)\b/gi) ?? []).length;
    if (uzMarkers >= ruMarkers && uzMarkers >= enMarkers && uzMarkers > 0) return "o'zbekcha";
    if (ruMarkers > enMarkers) return 'ruscha';
    if (enMarkers > 0) return 'inglizcha';
    return "o'zbekcha";
  }
  return "o'zbekcha";
}

/* ─────────── Sahnalar (har loyiha uchun alohida) ─────────── */

export type SceneStatus = 'pending' | 'generating' | 'done' | 'failed';
export type SceneVisualType = 'ai-video' | 'image';

export interface Scene {
  id: string;
  num: number;
  act: string;
  voiceText: string;
  visualDesc: string;
  visualPrompt: string;
  visualType: SceneVisualType;
  status: SceneStatus;
  resultUrl: string | null;
  resultKind: 'video' | 'photo' | null;
  /** Ushbu sahnaning taxminiy davomiyligi (sekund) — ovoz matnidan hisoblanadi */
  durationSec: number;
  /** Nechta kadr (rasm) kerak: har FRAME_SECONDS sekundga bittadan */
  frameCount: number;
  /** Yaratilgan kadrlar — kadr matni (Flow prompti) */
  frames: Array<{ num: number; prompt: string }>;
}

/** Har 6 sekundda kadr almashadi (Flow uchun rasm soni shu qoidadan chiqadi) */
export const FRAME_SECONDS = 6;

/** O'qish tezligi: ~14 belgi/sekund (o'zbekcha ovoz uchun o'rtacha) */
export const CHARS_PER_SECOND = 14;

/** Matn uzunligidan davomiylik (sekund) */
export function estimateSeconds(text: string): number {
  return Math.max(FRAME_SECONDS, Math.round(text.trim().length / CHARS_PER_SECOND));
}

/** Davomiylikdan kadrlar soni: har 6 sekundga 1 rasm */
export function framesForSeconds(seconds: number): number {
  return Math.max(1, Math.ceil(seconds / FRAME_SECONDS));
}

const SCENES_KEY = 'nurauto_scenes_v1';

function readAllScenes(): Record<string, Scene[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SCENES_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadScenes(projectId: string): Scene[] {
  return readAllScenes()[projectId] ?? [];
}

export function saveScenes(projectId: string, scenes: Scene[]) {
  try {
    const all = readAllScenes();
    all[projectId] = scenes;
    localStorage.setItem(SCENES_KEY, JSON.stringify(all));
  } catch {}
}

/** Ssenariyni ma'no bo'yicha sahnalarga bo'lish: Hook → Akt 1 → Akt 2 → Akt 3 */
/** Kadr rakurslari — har bir 6 sekundlik kadr uchun navbat bilan */
const SHOT_ANGLES = [
  'wide establishing shot, scene-setting view',
  'medium shot, main subject in action',
  'close-up, emotion and detail focus',
];

/** Sahna matnidan vizual tavsif yasash (takrorlanmaydigan qism) */
function sceneVisualBase(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 190);
}

/**
 * Ssenariyni sahnalarga bo'lish + HAR 6 SEKUNDGA BITTA KADR rejasi.
 * frames[] — Flow'ga ketadigan `#NN` promptlar (rasm soni shu yerdan olinadi).
 */
export function buildScenes(scriptText: string, styles: string[]): Scene[] {
  const styleTag = styles.filter(Boolean).join(', ');
  const chunks = splitIntoScenes(scriptText);
  const base = chunks.map((c) => sceneVisualBase(c.text));

  return chunks.map((s, i) => {
    const durationSec = estimateSeconds(s.text);
    const frameCount = framesForSeconds(durationSec);
    const frames = Array.from({ length: frameCount }, (_, f) => ({
      num: 0, // keyin global raqamlashda to'ldiriladi
      prompt: [
        base[i] || `scene ${i + 1}`,
        SHOT_ANGLES[f % SHOT_ANGLES.length],
        // kadrlar orasida mazmun o'zgarsin: keyingi gap bo'lagini ham qo'shamiz
        f > 0 && chunks[i + f] ? sceneVisualBase(chunks[i + f]!.text).slice(0, 90) : '',
        'central asian look, warm golden light',
        styleTag ? `Style: ${styleTag}` : '',
      ]
        .filter(Boolean)
        .join(', '),
    }));

    return {
      id: `sc-${i + 1}-${Math.random().toString(36).slice(2, 6)}`,
      num: i + 1,
      act: s.act,
      voiceText: s.text,
      visualDesc: base[i] ?? '',
      visualPrompt: frames[0]?.prompt ?? '',
      visualType: i % 2 === 0 ? 'ai-video' : 'image',
      status: 'pending',
      resultUrl: null,
      resultKind: null,
      durationSec,
      frameCount,
      frames,
    } as Scene;
  });
}

/** Barcha sahnalar kadrlarini global `#01..#NN` qilib raqamlash */
export function numberAllFrames(scenes: Scene[]): Scene[] {
  let n = 1;
  return scenes.map((s) => ({
    ...s,
    frames: s.frames.map((f) => {
      const withNum = { ...f, num: n };
      n += 1;
      return withNum;
    }),
  }));
}

/** Umumiy kadrlar soni (Flow'ga ketadigan rasmlar) */
export function totalFrames(scenes: Scene[]): number {
  return scenes.reduce((sum, s) => sum + framesForSeconds(s.durationSec || estimateSeconds(s.voiceText)), 0);
}

/** Umumiy davomiylik (sekund) */
export function totalDuration(scenes: Scene[]): number {
  return scenes.reduce(
    (sum, s) => sum + (s.durationSec || estimateSeconds(s.voiceText)),
    0,
  );
}

/** Flow uchun `#01 ...` kadrlar ro'yxati (bitta shablonda) */
export function buildFramePromptList(scenes: Scene[]): string {
  const numbered = numberAllFrames(scenes);
  const lines: string[] = [];
  for (const s of numbered) {
    for (const f of s.frames) {
      lines.push(`#${String(f.num).padStart(2, '0')} ${f.prompt}`);
    }
  }
  return lines.join('\n\n');
}

export function sceneStats(scenes: Scene[]) {
  const done = scenes.filter((s) => s.status === 'done').length;
  const failed = scenes.filter((s) => s.status === 'failed').length;
  return { done, failed, total: scenes.length };
}

export function formatTag(format: ProjectFormat): string {
  if (format === '9:16') return 'SHORTS';
  if (format === '1:1') return 'KVADRAT';
  if (format === '4:5') return 'PORTRET';
  return 'YOUTUBE';
}

export function statusLabel(status: ProjectStatus): string {
  if (status === 'ready') return 'Video tayyor';
  if (status === 'published') return 'Nashr etilgan';
  if (status === 'progress') return 'Jarayonda';
  return 'Reja bor';
}

export function progressPercent(p: Project): number {
  if (p.totalScenes === 0) return 0;
  return Math.round((p.doneScenes / p.totalScenes) * 100);
}
