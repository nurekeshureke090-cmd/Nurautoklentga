import type { ResearchResult } from '@/types';

// Research API historically returned display names, while dashboard buttons use IDs.
// Keep accepting both so results already stored in a user's session remain usable.
const NICHES: Record<string, string> = {
  horror: 'Horror Stories',
  horror_espanol: 'Horror Español',
  war_stories: 'War Stories',
  history: 'Uncover History',
};

export function researchMatchesNiche(research: ResearchResult | null, nicheId: string): boolean {
  return !!research && (nicheId === 'my_channel' ? research.source === 'channel' : research.niche === nicheId || research.niche === NICHES[nicheId]);
}

export function researchNicheId(niche: string): string {
  return Object.entries(NICHES).find(([id, name]) => niche === id || niche === name)?.[0] ?? niche;
}
