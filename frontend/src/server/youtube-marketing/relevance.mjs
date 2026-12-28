import { isLikelyIllustratedHorror } from '../../lib/horror-format.mjs';
// Keeps niche samples on-topic: right script, no clickbait, at least one niche term.
// Mirrors backend/src/modules/research/relevance.ts (separate package, kept in sync).
const GLOBAL_EXCLUDED = [
  'village life', 'travel vlog', 'vlog', 'urdu', 'hindi', 'restomod', 'prank',
  'moral story', 'moral stories', 'poor to rich', 'animal story', 'animal stories',
  'kids story', 'kids stories', '3d animated', '3d animation', 'toon world', 'sheru bhai',
  '#shorts', '18+', 'asmr', 'reaction', 'unboxing', 'tiktok', 'gameplay', 'trailer',
  // Fashion/fetish clickbait that abuses the word "history" (e.g. "hosiery history").
  'hosiery', 'pantyhose', 'stockings', 'stocking', 'nylon', 'nylons', 'tights', 'lingerie', 'bikini', 'try on', 'try-on', 'how to wear', 'outfit', 'haul', 'makeup', 'fashion', 'sexy', 'hot girls',
];

/**
 * 'How I made it with AI' / tutorial videos: they borrow a niche's words ('documentary',
 * 'history') but are about the tool, not the topic. Checked on the title only. Mirrors relevance.ts.
 */
const AI_TUTORIAL_TERMS = [
  'tutorial', 'tutorials', 'plugin', 'free method', 'full method', 'step by step', 'step-by-step', 'faceless',
  'youtube automation', 'make money', 'chatgpt', 'chat gpt', 'openai', 'midjourney', 'elevenlabs', 'eleven labs',
  'invideo', 'capcut', 'heygen', 'pictory', 'stable diffusion', 'leonardo ai', 'nano banana', 'google flow',
  'text to video', 'text-to-video', 'image to video', 'image-to-video', 'ai video', 'ai videos', 'ai documentary',
  'ai documentaries', 'ai generated', 'ai-generated', 'ai animation', 'ai animations', 'ai tool', 'ai tools',
  'ai voice', 'ai prompt', 'ai prompts', 'with ai', 'using ai', 'ai can', 'claude ai', 'claude code', 'gemini ai',
  'gpt-4', 'gpt-4o', 'gpt-5', 'prompt', 'prompts',
];
/** Tool names that are also ordinary words (Claude Monet, Project Gemini): only with a making/tutorial signal. */
const AI_TOOL_NAMES = ['claude', 'gemini', 'sora', 'veo', 'kling', 'runway', 'grok', 'gpt', 'copilot', 'perplexity', 'ai'];
const MAKING_SIGNALS = [
  'i made', 'we made', 'how i made', 'how to make', 'how to create', 'make', 'makes', 'making', 'create', 'creates',
  'creating', 'generate', 'generates', 'generated', 'generator', 'skill', 'viral', 'free', 'workflow', 'animation',
  'course', 'guide', 'method', 'setup', 'install', 'full tutorial', 'netflix style',
];
const SELF_MADE = /(^|[^\p{L}])(i|we) (just )?(made|created|built|generated)([^\p{L}]|$)/u;
const MEDIA_WORDS = ['video', 'videos', 'documentary', 'documentaries', 'channel', 'animation', 'film', 'movie'];

/** True for 'I made a viral documentary with Claude / Gemini (free method)' style titles. */
export function isAiTutorialTitle(title) {
  const t = String(title ?? '').toLocaleLowerCase();
  if (AI_TUTORIAL_TERMS.some(term => hasTerm(t, term))) return true;
  if (AI_TOOL_NAMES.some(name => hasTerm(t, name)) && MAKING_SIGNALS.some(s => hasTerm(t, s))) return true;
  return SELF_MADE.test(t) && MEDIA_WORDS.some(w => hasTerm(t, w));
}

export function latinShare(text) {
  const letters = String(text).match(/\p{L}/gu) ?? [];
  if (!letters.length) return 0;
  return letters.filter(ch => /\p{Script=Latin}/u.test(ch)).length / letters.length;
}

/** Full documentaries, not "in 20 minutes" cartoons or podcasts. */
export function isFullDocumentaryTitle(title) {
  const t = String(title ?? '').toLocaleLowerCase();
  if (/\bin \d+ minutes\b/.test(t) || /\bin under \d+/.test(t)) return false;
  if (/\b(animated|animation|cartoon|minecraft|podcast|podcasts|explained|stickman|portrayed by|2d)\b/.test(t)) return false;
  return /\b(documentary|complete history|full history|entire history)\b/.test(t);
}

function hasTerm(haystack, term) {
  const t = term.toLocaleLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${t}($|[^\\p{L}\\p{N}])`, 'u').test(haystack);
}

function isMismatchedLanguage(video, expected) {
  if (!expected) return false;
  const lang = String(video?.defaultAudioLanguage || video?.defaultLanguage || '').trim().toLowerCase();
  if (!lang || lang === 'und' || lang === 'zxx' || lang === 'mul') return false;
  const base = lang.split(/[-_]/)[0];
  return Boolean(base) && base !== expected.toLowerCase();
}

export function isRelevantVideo(video, config) {
  if (config.animatedHorrorOnly && !isLikelyIllustratedHorror(video)) return false;
  const title = String(video?.title ?? '');
  const description = String(video?.description ?? '');
  const channelTitle = String(video?.channelTitle || video?.videoOwnerChannelTitle || '');
  const titleLower = title.toLocaleLowerCase();
  const channelLower = channelTitle.toLocaleLowerCase();
  const text = `${titleLower} ${description.toLocaleLowerCase()}`;
  const isLatinLang = ['en', 'es', 'fr', 'de', 'pt', 'it'].includes(config.language);
  if (isLatinLang && latinShare(title) < 0.85) return false;
  if (isLatinLang && (channelTitle.match(/\p{L}/gu) ?? []).length >= 3 && latinShare(channelTitle) < 0.7) return false;
  if (isLatinLang && (description.match(/\p{L}/gu) ?? []).length >= 25 && latinShare(description) < 0.7) return false;
  if (isMismatchedLanguage(video, config.language)) return false;
  if (isAiTutorialTitle(title)) return false;
  if (config.documentaryOnly && !isFullDocumentaryTitle(title)) return false;
  for (const term of [...GLOBAL_EXCLUDED, ...(config.excludedTerms ?? [])]) {
    if (hasTerm(titleLower, term) || (channelLower && hasTerm(channelLower, term))) return false;
  }
  const required = config.requiredTerms ?? [];
  // requiredInTitle: the niche word must be in the title (descriptions are full of tag spam).
  const haystack = config.requiredInTitle ? titleLower : text;
  return !required.length || required.some(term => hasTerm(haystack, term));
}
