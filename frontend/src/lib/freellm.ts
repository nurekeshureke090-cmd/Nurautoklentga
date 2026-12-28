import { researchNicheLabel } from './research-niche';
import type { AIAnalysis, AIAnalysisResponse, ResearchResult, VideoIdea, VideoIdeasResponse } from '@/types';

const URL_KEY = 'nurauto_freellm_url';
const KEY_KEY = 'nurauto_freellm_key';
const DEFAULT_URL = 'http://127.0.0.1:3001/v1';

export function freellmUrl(): string {
  try { return localStorage.getItem(URL_KEY) || DEFAULT_URL; } catch { return DEFAULT_URL; }
}

export function freellmKey(): string {
  try { return localStorage.getItem(KEY_KEY) || ''; } catch { return ''; }
}

export function saveFreellm(url: string, key: string) {
  try {
    localStorage.setItem(URL_KEY, url.trim() || DEFAULT_URL);
    localStorage.setItem(KEY_KEY, key.trim());
  } catch { /* private mode */ }
}

function parseObject(text: string): Record<string, unknown> {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('FreeLLMAPI JSON qaytarmadi.');
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

export async function freellmChat(prompt: string, maxTokens = 1400): Promise<string> {
  const base = freellmUrl().replace(/\/$/, '');
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const key = freellmKey();
  if (key) headers.authorization = `Bearer ${key}`;
  let response: Response;
  try {
    response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: 'auto', messages: [{ role: 'user', content: prompt }], max_tokens: maxTokens }),
    });
  } catch {
    throw new Error('FreeLLMAPI topilmadi. Shu kompyuterdagi FreeLLMAPI ochiq bo‘lsin (odatda http://127.0.0.1:3001).');
  }
  if (response.status === 401) throw new Error('FreeLLMAPI kaliti kerak. Ilovadagi unified key ni yozing.');
  if (!response.ok) throw new Error(`FreeLLMAPI javob bermadi (${response.status}).`);
  const payload = await response.json().catch(() => null) as { choices?: Array<{ message?: { content?: string } }> } | null;
  const text = payload?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new Error('FreeLLMAPI bo‘sh javob qaytardi.');
  return text;
}

export async function freellmAnalyze(research: ResearchResult, progress?: (message: string) => void): Promise<AIAnalysisResponse> {
  const videos = (research.videos ?? []).slice(0, 12).map((v) => `${String(v.title).slice(0, 110)} (${Number(v.viewCount) || 0} views)`).join('\n');
  if (!videos) throw new Error('Tadqiqotda video topilmadi.');
  progress?.('FreeLLMAPI tahlil qilmoqda…');
  const started = Date.now();
  const text = await freellmChat(`Analyze this YouTube title sample in Uzbek. Use only these titles. Do not invent retention, CTR or audience data.\nNiche: ${researchNicheLabel(research.niche).slice(0, 120)}\nVideos:\n${videos}\nReturn JSON only: {"marketSummary":"","successfulPatterns":[""],"avoidPatterns":[""],"contentGaps":[""],"recommendedDirection":"","audienceProfile":"","confidence":0}`);
  const parsed = parseObject(text);
  const str = (v: unknown) => typeof v === 'string' ? v.slice(0, 2000) : '';
  const list = (v: unknown) => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 8).map((x) => x.slice(0, 400)) : [];
  const summary = str(parsed.marketSummary);
  const direction = str(parsed.recommendedDirection) || list(parsed.successfulPatterns)[0] || summary;
  if (!summary || !direction) throw new Error('FreeLLMAPI to‘liq tahlil qaytarmadi.');
  const analysis: AIAnalysis = {
    marketSummary: summary,
    recommendedDirection: direction,
    audienceProfile: str(parsed.audienceProfile),
    successfulPatterns: list(parsed.successfulPatterns),
    avoidPatterns: list(parsed.avoidPatterns),
    contentGaps: list(parsed.contentGaps),
    confidence: typeof parsed.confidence === 'number' ? Math.max(0, Math.min(100, parsed.confidence)) : 0,
  };
  return { analysis, metrics: { model: 'FreeLLMAPI', responseTime: Date.now() - started, totalTokens: 0 } };
}

export async function freellmIdeas(research: ResearchResult, analysis: AIAnalysis): Promise<VideoIdeasResponse> {
  const titles = (research.videos ?? []).slice(0, 8).map((v, i) => `${i + 1}. ${String(v.title).slice(0, 120)}`).join('\n');
  if (!titles) throw new Error('Tadqiqotda video topilmadi.');
  const text = await freellmChat(`Create 3 original history-documentary YouTube ideas from these titles. Do not copy them. Titles 40-60 characters, concrete subject first. Match the language of the titles.\nNiche: ${researchNicheLabel(research.niche).slice(0, 120)}\nDirection: ${analysis.recommendedDirection.slice(0, 300)}\nVideos:\n${titles}\nReturn JSON only: {"ideas":[{"title":"","hook":"","summary":"","whyItWillWork":"","thumbnailConcept":"","thumbnailText":"","searchKeywords":[""]}]}`, 1600);
  const parsed = parseObject(text);
  const raw = Array.isArray(parsed.ideas) ? parsed.ideas : [];
  const ideas: VideoIdea[] = raw.slice(0, 3).map((item, index): VideoIdea => {
    const row = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const title = typeof row.title === 'string' && row.title.trim() ? row.title.trim().slice(0, 90) : `Idea ${index + 1}`;
    const keywords = Array.isArray(row.searchKeywords) ? row.searchKeywords.filter((x): x is string => typeof x === 'string').slice(0, 6) : [];
    return {
      id: index + 1,
      title,
      hook: typeof row.hook === 'string' ? row.hook.slice(0, 400) : '',
      summary: typeof row.summary === 'string' ? row.summary.slice(0, 500) : '',
      whyItWillWork: typeof row.whyItWillWork === 'string' ? row.whyItWillWork.slice(0, 400) : '',
      targetEmotion: 'curiosity',
      viralScore: 0,
      estimatedCTR: 'unknown',
      estimatedRetention: 'unknown',
      competition: 'Medium',
      difficulty: 'Medium',
      estimatedDuration: '10 min',
      thumbnailConcept: typeof row.thumbnailConcept === 'string' ? row.thumbnailConcept.slice(0, 300) : '',
      thumbnailText: typeof row.thumbnailText === 'string' ? row.thumbnailText.slice(0, 40) : '',
      searchKeywords: keywords,
      targetAudience: '',
      seriesPotential: 0,
      contentGapUsed: analysis.recommendedDirection.slice(0, 200),
      risks: [],
      nextPossibleVideos: [],
    };
  }).filter((idea) => idea.title);
  if (!ideas.length) throw new Error('FreeLLMAPI g‘oya qaytarmadi.');
  return { ideas, topIdeas: ideas.map((idea) => ({ ...idea, score: 0, scoreBreakdown: { viralPotential: 0, competitionGap: 0, audienceFit: 0, originality: 0, executionFeasibility: 0 } })) };
}
