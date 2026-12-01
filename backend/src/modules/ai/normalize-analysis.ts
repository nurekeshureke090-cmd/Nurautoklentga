import type { AIAnalysisResponse } from './ai.types.js';

export function normalizeAnalysis(raw: Record<string, unknown>): AIAnalysisResponse {
  const text = (value: unknown) => typeof value === 'string' ? value : '';
  const list = (value: unknown) => Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 20) : typeof value === 'string' && value.trim() ? [value] : [];
  return {
    marketSummary: text(raw.marketSummary),
    successfulPatterns: list(raw.successfulPatterns),
    avoidPatterns: list(raw.avoidPatterns),
    contentGaps: list(raw.contentGaps),
    recommendedDirection: text(raw.recommendedDirection),
    audienceProfile: text(raw.audienceProfile),
    confidence: typeof raw.confidence === 'number' && Number.isFinite(raw.confidence) ? raw.confidence : 0,
  };
}

