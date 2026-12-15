/**
 * A Roblox job: the one idea from the niche analysis + the user's edit choices.
 * Saved in localStorage (small). The gameplay file itself stays in the browser tab
 * and has to be chosen again after a reload.
 */

import type { VideoIdea } from '@/types';

export interface RobloxSource { videoId: string; title: string; channelTitle?: string; viewCount?: number }

export interface RobloxWork {
  id: string;
  createdAt: number;
  updatedAt: number;
  idea: VideoIdea;
  marketSummary?: string;
  sources: RobloxSource[];
  aspect: '16:9' | '9:16';
  /** auto = keep the player's voice if the AI hears it, otherwise generate. */
  voiceMode: 'auto' | 'keep' | 'generate';
  /** Gemini prebuilt voice name for generated commentary. */
  voice: string;
  language: 'en' | 'uz' | 'ru' | 'es';
}

const KEY = 'nurauto_roblox_works_v1';

function all(): RobloxWork[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((w): w is RobloxWork => !!w && typeof w.id === 'string' && !!w.idea?.title) : [];
  } catch { return []; }
}

export function listRobloxWorks(): RobloxWork[] {
  return all().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadRobloxWork(id: string): RobloxWork | null {
  return all().find((w) => w.id === id) ?? null;
}

export function saveRobloxWork(work: RobloxWork): void {
  const rest = all().filter((w) => w.id !== work.id);
  localStorage.setItem(KEY, JSON.stringify([{ ...work, updatedAt: Date.now() }, ...rest].slice(0, 30)));
}

export function newRobloxWork(id: string, idea: VideoIdea, sources: RobloxSource[], marketSummary?: string): RobloxWork {
  return { id, createdAt: Date.now(), updatedAt: Date.now(), idea, sources: sources.slice(0, 6), marketSummary, aspect: '16:9', voiceMode: 'auto', voice: 'Puck', language: 'en' };
}

/** When the AI did not return a recording plan, a generic one that fits any Roblox game. */
export function recordingPlanOf(idea: VideoIdea): string[] {
  if (idea.recordingPlan?.length) return idea.recordingPlan;
  const game = idea.robloxGame || 'the game';
  return [
    `Open ${game} and record the first 5 seconds showing the challenge from the title.`,
    'Play normally and keep recording; do not stop between attempts.',
    'Try something risky or funny at least 2-3 times (fails are great content).',
    'Record the big moment (win, rare item, escape) without cutting.',
    'Finish with the result screen or your character celebrating.',
  ];
}
