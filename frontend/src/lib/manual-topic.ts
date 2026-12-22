import type { AIAnalysisResponse, ResearchResult, VideoIdea, VoiceSettings } from '@/types';
import { newStudioWork, type StudioWork } from './unified-studio';

/** User-provided title is the subject, not a verified claim or a market result. */
export function manualTitleIdea(input: string): VideoIdea {
  const title = input.replace(/\s+/gu, ' ').trim();
  if (title.length < 3 || title.length > 200) throw new Error('Sarlavha 3–200 belgidan iborat bo‘lsin.');
  return { id: 1, title, hook: '', summary: '', whyItWillWork: '', targetEmotion: '', viralScore: 0, estimatedCTR: 'Unknown', estimatedRetention: 'Unknown', competition: 'Medium', difficulty: 'Medium', estimatedDuration: '', thumbnailConcept: '', thumbnailText: '', searchKeywords: [], targetAudience: '', seriesPotential: 0, contentGapUsed: '', risks: ['User-provided topic and generated claims require independent verification.'], nextPossibleVideos: [], inspiredByVideos: [] };
}

/** Empty context is explicitly labelled; no YouTube result or AI analysis is invented. */
export function manualTopicContext(niche: string, language: string): { research: ResearchResult; analysis: AIAnalysisResponse } {
  return {
    research: { niche, language, manualTopic: true, videoCount: 0, averageViews: 0, averageLikes: 0, averageComments: 0, videos: [], keywords: [], titlePatterns: [], competitors: [], generatedAt: new Date().toISOString() },
    analysis: { analysis: { marketSummary: 'No market analysis was performed for this user-provided topic.', successfulPatterns: [], avoidPatterns: [], contentGaps: [], recommendedDirection: 'Write about the exact user-provided title. Do not claim that market research was performed.', audienceProfile: '', confidence: 0 }, metrics: { responseTime: 0, totalTokens: 0, model: 'manual-topic-no-analysis' } },
  };
}

/** Always insert a new work; never modify an existing work or start AI requests. */
export function manualTitleWork(id: string, voice: VoiceSettings, style: string, niche: string, title: string): StudioWork {
  if (!id) throw new Error('Yangi ish raqami topilmadi.');
  const idea = manualTitleIdea(title);
  const { research, analysis } = manualTopicContext(niche, voice.language);
  return { ...newStudioWork(id, voice, style), ...(niche === 'vault_verse' ? { durationMinutes: 10, secondsPerShot: 7 } : {}), niche, idea, research, analysis, researchProvider: 'manual', ideaOrigin: 'manual' };
}
