/** Keep old persisted niche names compatible without exposing them as public labels. */
export function isAnimationNiche(niche: string): boolean {
  return niche === 'vault_verse' || niche === 'Vault & Verse' || niche === '2D Animation';
}
/** Roblox gameplay niche: the user records the game himself, the site edits it. */
export function isRobloxNiche(niche: string): boolean {
  return niche === 'roblox' || niche === 'Roblox Gaming';
}
export function nicheLabel(niche: string): string {
  return isAnimationNiche(niche) ? '2D Animation' : niche;
}
