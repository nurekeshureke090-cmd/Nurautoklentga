import { type NicheConfig, type YouTubeVideo } from "./research.types.js";

/** Clickbait/off-topic markers that never belong in any NurAuto niche sample. */
const GLOBAL_EXCLUDED = [
  "village life", "travel vlog", "vlog", "urdu", "hindi", "restomod", "prank",
  "#shorts", "18+", "asmr", "reaction", "unboxing", "tiktok", "gameplay", "trailer",
  // Fashion/fetish clickbait that abuses the word "history" (e.g. "hosiery history").
  "hosiery", "pantyhose", "stockings", "stocking", "nylon", "nylons", "tights", "lingerie", "bikini", "try on", "try-on", "how to wear", "outfit", "haul", "makeup", "fashion", "sexy", "hot girls",
];

const lower = (s: string) => s.toLocaleLowerCase();

/**
 * "How I made it with AI" / tutorial videos: they borrow a niche's words ("documentary",
 * "history") but are about the tool, not the topic. Checked on the title only.
 */
const AI_TUTORIAL_TERMS = [
  "tutorial", "tutorials", "plugin", "free method", "full method", "step by step", "step-by-step", "faceless",
  "youtube automation", "make money", "chatgpt", "chat gpt", "openai", "midjourney", "elevenlabs", "eleven labs",
  "invideo", "capcut", "heygen", "pictory", "stable diffusion", "leonardo ai", "nano banana", "google flow",
  "text to video", "text-to-video", "image to video", "image-to-video", "ai video", "ai videos", "ai documentary",
  "ai documentaries", "ai generated", "ai-generated", "ai animation", "ai animations", "ai tool", "ai tools",
  "ai voice", "ai prompt", "ai prompts", "with ai", "using ai", "ai can", "claude ai", "claude code", "gemini ai",
  "gpt-4", "gpt-4o", "gpt-5", "prompt", "prompts",
];
/** Tool names that are also ordinary words (Claude Monet, Project Gemini): only with a making/tutorial signal. */
const AI_TOOL_NAMES = ["claude", "gemini", "sora", "veo", "kling", "runway", "grok", "gpt", "copilot", "perplexity", "ai"];
const MAKING_SIGNALS = [
  "i made", "we made", "how i made", "how to make", "how to create", "make", "makes", "making", "create", "creates",
  "creating", "generate", "generates", "generated", "generator", "skill", "viral", "free", "workflow", "animation",
  "course", "guide", "method", "setup", "install", "full tutorial", "netflix style",
];
const SELF_MADE = /(^|[^\p{L}])(i|we) (just )?(made|created|built|generated)([^\p{L}]|$)/u;
const MEDIA_WORDS = ["video", "videos", "documentary", "documentaries", "channel", "animation", "film", "movie"];

/** True for "I made a viral documentary with Claude / Gemini (free method)" style titles. */
export function isAiTutorialTitle(title: string): boolean {
  const t = lower(title ?? "");
  if (AI_TUTORIAL_TERMS.some((term) => hasTerm(t, term))) return true;
  if (AI_TOOL_NAMES.some((name) => hasTerm(t, name)) && MAKING_SIGNALS.some((s) => hasTerm(t, s))) return true;
  return SELF_MADE.test(t) && MEDIA_WORDS.some((w) => hasTerm(t, w));
}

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

function isMismatchedLanguage(
  video: { defaultAudioLanguage?: string; defaultLanguage?: string },
  expected: string | undefined,
): boolean {
  if (!expected) return false;
  const lang = String(video.defaultAudioLanguage || video.defaultLanguage || "").trim().toLowerCase();
  if (!lang || lang === "und" || lang === "zxx" || lang === "mul") return false;
  const base = lang.split(/[-_]/)[0];
  return Boolean(base) && base !== expected.toLowerCase();
}

/** True when a video plausibly belongs to the niche: right script, no clickbait, on-topic. */
export function isRelevantVideo(
  video: Pick<YouTubeVideo, "title" | "description"> & Partial<Pick<YouTubeVideo, "channelTitle">> & {
    defaultAudioLanguage?: string;
    defaultLanguage?: string;
  },
  config: Pick<NicheConfig, "language" | "requiredTerms" | "excludedTerms" | "requiredInTitle">,
): boolean {
  const title = video.title ?? "";
  const description = video.description ?? "";
  const channelTitle = video.channelTitle ?? "";
  const text = lower(`${title} ${description}`);
  const titleLower = lower(title);
  const channelLower = lower(channelTitle);
  const isLatinLang = ["en", "es", "fr", "de", "pt", "it"].includes(config.language);
  if (isLatinLang && latinShare(title) < 0.85) return false;
  if (isLatinLang && (channelTitle.match(/\p{L}/gu) ?? []).length >= 3 && latinShare(channelTitle) < 0.7) return false;
  if (isLatinLang && (description.match(/\p{L}/gu) ?? []).length >= 25 && latinShare(description) < 0.7) return false;
  if (isMismatchedLanguage(video, config.language)) return false;
  if (isAiTutorialTitle(title)) return false;
  for (const term of [...GLOBAL_EXCLUDED, ...(config.excludedTerms ?? [])]) {
    if (hasTerm(titleLower, term) || (channelLower && hasTerm(channelLower, term))) return false;
  }
  const required = config.requiredTerms ?? [];
  // requiredInTitle: the niche word must be in the title (descriptions are full of tag spam).
  const haystack = config.requiredInTitle ? titleLower : text;
  if (required.length && !required.some((term) => hasTerm(haystack, term))) return false;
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
