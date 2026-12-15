import type { ResearchResult } from '@/types';

// Research API historically returned display names, while dashboard buttons use IDs.
// Keep accepting both so results already stored in a user's session remain usable.
const NICHES: Record<string, string> = {
  horror: 'Horror Stories',
  horror_espanol: 'Horror Español',
  alien_dance: 'Alien Dance (Kids)',
  war_stories: 'War Stories',
  history: 'Uncover History',
  vault_verse: '2D Animation',
  entire_history: 'Full History Documentaries',
  roblox: 'Roblox Gaming',
};

// Historical name is accepted for previously stored research, but not displayed or sent as a niche label.
export function researchNicheLabel(niche: string): string {
  return niche === 'vault_verse' || niche === 'Vault & Verse' || niche === '2D Animation' ? '2D Animation' : niche;
}

export function researchMatchesNiche(research: ResearchResult | null, nicheId: string): boolean {
  return !!research && (nicheId === 'my_channel' ? research.source === 'channel' : researchNicheId(research.niche) === nicheId);
}

export function researchNicheId(niche: string): string {
  if (researchNicheLabel(niche) === '2D Animation') return 'vault_verse';
  return Object.entries(NICHES).find(([id, name]) => niche === id || niche === name)?.[0] ?? niche;
}
