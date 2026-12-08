// Keeps niche samples on-topic: right script, no clickbait, at least one niche term.
// Mirrors backend/src/modules/research/relevance.ts (separate package, kept in sync).
const GLOBAL_EXCLUDED = [
  'village life', 'travel vlog', 'vlog', 'urdu', 'hindi', 'restomod', 'prank',
  '#shorts', '18+', 'asmr', 'reaction', 'unboxing', 'tiktok', 'gameplay', 'trailer',
  // Fashion/fetish clickbait that abuses the word "history" (e.g. "hosiery history").
  'hosiery', 'pantyhose', 'stockings', 'stocking', 'nylon', 'nylons', 'tights', 'lingerie', 'bikini', 'try on', 'try-on', 'how to wear', 'outfit', 'haul', 'makeup', 'fashion', 'sexy', 'hot girls',
];

export function latinShare(text) {
  const letters = String(text).match(/\p{L}/gu) ?? [];
  if (!letters.length) return 0;
  return letters.filter(ch => /\p{Script=Latin}/u.test(ch)).length / letters.length;
}

function hasTerm(haystack, term) {
  const t = term.toLocaleLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${t}($|[^\\p{L}\\p{N}])`, 'u').test(haystack);
}

export function isRelevantVideo(video, config) {
  const title = String(video?.title ?? '');
  const titleLower = title.toLocaleLowerCase();
  const text = `${titleLower} ${String(video?.description ?? '').toLocaleLowerCase()}`;
  if (['en', 'es', 'fr', 'de', 'pt', 'it'].includes(config.language) && latinShare(title) < 0.85) return false;
  for (const term of [...GLOBAL_EXCLUDED, ...(config.excludedTerms ?? [])]) if (hasTerm(titleLower, term)) return false;
  const required = config.requiredTerms ?? [];
  return !required.length || required.some(term => hasTerm(text, term));
}
