import { ApiError, thumbnailApi } from '@/lib/api';
import { readGateway } from '@/lib/experiential';
import { generateBrowserThumbnail } from '@/lib/pollinations-thumbnail';
import type { AIAnalysis, ResearchResult, Thumbnail, VideoIdea } from '@/types';

/** Never bypass an explicitly selected provider or an ambiguous server timeout. */
export async function generateThumbnailConcept(idea: VideoIdea, research: ResearchResult, analysis: AIAnalysis, signal: AbortSignal, confirmFallback: () => boolean, onFallback: () => void): Promise<Thumbnail> {
  const experientialSelected = readGateway().enabled;
  try {
    return (await thumbnailApi.generate(idea, research, analysis, signal)).thumbnail;
  } catch (error) {
    const code = error instanceof ApiError ? (error.data as { code?: string } | undefined)?.code : undefined;
    if (signal.aborted || experientialSelected || readGateway().enabled || code !== 'POLLINATIONS_THUMBNAIL_FALLBACK') throw error;
    if (!confirmFallback()) throw error;
    onFallback();
    const extras = idea as VideoIdea & { thumbnailStyle?: string };
    const fallbackIdea = !extras.thumbnailStyle && /^horror(?:_|$)/i.test(research.niche ?? '') ? { ...idea, thumbnailStyle: 'cinematic-horror' } : idea;
    return generateBrowserThumbnail(fallbackIdea, signal);
  }
}
