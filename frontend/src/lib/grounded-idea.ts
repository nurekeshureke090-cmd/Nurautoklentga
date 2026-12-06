import type { ResearchResult, VideoIdea, VideoIdeasResponse } from '@/types';

type Video = NonNullable<ResearchResult['videos']>[number];
// A conservative lexical check, not a semantic or factual verification.
const GENERIC = new Set(['this','that','with','from','what','when','where','their','they','were','about','video','story','stories','history','historical','ancient','documentary','mystery','secret','secrets','hidden','world','true','real','most','these','every','your','into','first','last','never','horror','terror','historia','historias','guerra','battle','warfare']);
function tokens(text: string): Set<string> {
  return new Set((text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(word => word.length >= 4 && !GENERIC.has(word)));
}
export function lifetimeViewsPerDay(video: Video, observedAt: string): number | null {
  const published = Date.parse(video.publishedAt), observed = Date.parse(observedAt);
  if (!Number.isFinite(published) || !Number.isFinite(observed) || published > observed || !Number.isFinite(video.viewCount) || video.viewCount < 0) return null;
  return Math.round(video.viewCount / Math.max(1, (observed - published) / 86400000));
}
/** A conservative literal match to help reject unrelated search results, not semantic proof. */
export function matchingTopicVideos(title: string, videos: Video[]): Video[] {
  const words = tokens(title);
  if (words.size < 2) return [];
  return videos.filter(video => [...tokens(video.title)].filter(word => words.has(word)).length >= 2);
}

/** A relative sample comparison, not proof of an actual YouTube trend. */
export function topicEvidenceMetrics(matches: Video[], sample: Video[]) {
  const views = sample.map(v => v.viewCount).filter(n => Number.isFinite(n) && n >= 0).sort((a,b)=>a-b);
  const middle = Math.floor(views.length / 2);
  const median = views.length ? (views.length % 2 ? views[middle]! : (views[middle-1]! + views[middle]!) / 2) : 0;
  const peak = matches.reduce((max,v)=>Number.isFinite(v.viewCount) ? Math.max(max,v.viewCount) : max, 0);
  const channelCount = new Set(matches.map(v=>v.channelId).filter(Boolean)).size;
  return { median, peak, channelCount, sufficient:channelCount >= 2 && median > 0 && peak >= median };
}

/** Only 1-based references to the ten titles actually sent to the idea model count. */
export function groundedIdea(result: VideoIdeasResponse, research: ResearchResult): { idea: VideoIdea; sources: Video[] } | null {
  const videos = (research.videos ?? []).slice(0,10);
  const candidates = result.topIdeas?.length ? result.topIdeas : (result.ideas ?? []);
  const grounded = candidates.flatMap(idea => {
    if (!idea || typeof idea.title !== 'string' || !idea.title.trim()) return [];
    const words = tokens(`${idea.title} ${idea.hook || ''} ${idea.summary || ''}`);
    const refs = Array.isArray(idea.inspiredByVideos) ? idea.inspiredByVideos : [];
    const sources = [...new Set(refs)].flatMap(ref => Number.isInteger(ref) && ref >= 1 && ref <= videos.length && videos[ref-1] ? [videos[ref-1]!] : [])
      .filter(video => [...tokens(video.title)].some(word => words.has(word)) && lifetimeViewsPerDay(video, research.generatedAt) !== null);
    if (!sources.length) return [];
    const score = Math.max(...sources.map(video => lifetimeViewsPerDay(video, research.generatedAt) ?? 0));
    return [{idea, sources, score}];
  });
  grounded.sort((a,b)=>b.score-a.score);
  const best = grounded[0];
  return best ? {idea:best.idea,sources:best.sources} : null;
}
