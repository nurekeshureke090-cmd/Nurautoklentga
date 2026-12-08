import { type NicheConfig, type YouTubeVideo } from "./research.types.js";

/** Clickbait/off-topic markers that never belong in any NurAuto niche sample. */
const GLOBAL_EXCLUDED = [
  "village life", "travel vlog", "vlog", "urdu", "hindi", "restomod", "prank",
  "#shorts", "18+", "asmr", "reaction", "unboxing", "tiktok", "gameplay", "trailer",
  // Fashion/fetish clickbait that abuses the word "history" (e.g. "hosiery history").
  "hosiery", "pantyhose", "stockings", "stocking", "nylon", "nylons", "tights", "lingerie", "bikini", "try on", "try-on", "how to wear", "outfit", "haul", "makeup", "fashion", "sexy", "hot girls",
];

const lower = (s: string) => s.toLocaleLowerCase();

/** Share of letters that are Latin (incl. accents). Titles in other scripts are off-language. */
export function latinShare(text: string): number {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (!letters.length) return 0;
  const latin = letters.filter((ch) => /\p{Script=Latin}/u.test(ch)).length;
  return latin / letters.length;
}

function hasTerm(haystack: string, term: string): boolean {
  const t = lower(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${t}($|[^\\p{L}\\p{N}])`, "u").test(haystack);
}

/** True when a video plausibly belongs to the niche: right script, no clickbait, on-topic. */
export function isRelevantVideo(
  video: Pick<YouTubeVideo, "title" | "description">,
  config: Pick<NicheConfig, "language" | "requiredTerms" | "excludedTerms">,
): boolean {
  const title = video.title ?? "";
  const text = lower(`${title} ${video.description ?? ""}`);
  const titleLower = lower(title);
  if (["en", "es", "fr", "de", "pt", "it"].includes(config.language) && latinShare(title) < 0.85) return false;
  for (const term of [...GLOBAL_EXCLUDED, ...(config.excludedTerms ?? [])]) {
    if (hasTerm(titleLower, term)) return false;
  }
  const required = config.requiredTerms ?? [];
  if (required.length && !required.some((term) => hasTerm(text, term))) return false;
  return true;
}

/**
 * Keep relevant videos, most viewed first. The niche's minViews floor applies only
 * when enough videos clear it, so a narrow niche still returns a usable sample.
 */
export function selectNicheVideos(videos: YouTubeVideo[], config: NicheConfig, max: number): YouTubeVideo[] {
  const relevant = videos.filter((v) => isRelevantVideo(v, config)).sort((a, b) => b.viewCount - a.viewCount);
  const popular = relevant.filter((v) => v.viewCount >= config.minViews);
  return (popular.length >= 10 ? popular : relevant).slice(0, max);
}
