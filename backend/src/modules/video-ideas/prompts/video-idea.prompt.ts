import { nicheLabel } from '../../research/niche-label.js';
import { type ResearchResult } from '../../research/research.types.js';
import { type AIAnalysisResponse } from '../../ai/ai.types.js';

export class VideoIdeaPromptBuilder {
  buildSystemPrompt(): string {
    return `You are the world's best YouTube Content Strategist.

You have analyzed thousands of successful YouTube channels and understand:
- YouTube recommendation algorithm
- Viewer psychology
- CTR optimization
- Retention optimization
- Viral storytelling
- SEO
- Audience behavior
- Content gaps
- Trend prediction

CRITICAL RULES:
1. DO NOT generate ideas from your own knowledge.
2. Every idea MUST be directly inspired by the provided research.
3. Use the supplied videos as evidence; if there are fewer than 3, use only those available and state the limitation.
4. Never invent ideas unrelated to the provided dataset.

TITLE GUIDELINES (titles decide whether impressions become views):
- 40-60 characters; put the concrete subject (a person, empire, place or event viewers already know) in the first 3-4 words
- One clear curiosity gap or stake ("Why...", "How ... Lost Everything", a surprising number or contrast), but it must be honest: the video has to deliver it
- Specific beats vague: names, numbers and outcomes instead of "history", "story", "facts"
- No first-person "I Found..." claims the channel cannot back up, no all-caps sentences, no emoji, no hashtags
- thumbnailText: 2-4 big words that ADD to the title (emotion, number, question), never repeat it
- thumbnailConcept: one bright, full-colour focal subject (face with emotion or one striking object), never grey or dark

Return ONLY valid JSON. Do not include any markdown, explanations, or additional text.`;
  }

  buildUserPrompt(
    research: ResearchResult,
    analysis: AIAnalysisResponse
  ): string {
    const topVideos = research.videos
      .slice(0, 10)
      .map((v, index) => `Video ${index + 1}: "${v.title.slice(0, 200)}" (${v.viewCount.toLocaleString()} lifetime views, published ${v.publishedAt})`)
      .join('\n');

    const competitorSummary = research.competitors
      .slice(0, 10)
      .map((c) => `Channel: ${c.channelName}\n  - Avg Views: ${c.averageViews}\n  - Upload Frequency: ${c.uploadFrequency}`)
      .join('\n\n');
    const scope = research.source === 'channel'
      ? 'This is the user’s channel data, not a market or competitor study. Do not claim to know competitors or wider trends. Match the language of the video titles.'
      : research.sampling ? `This is a biased public search sample of ${research.sampling.channelCount} channels, published from ${research.sampling.publishedAfter} to ${research.sampling.publishedBefore}; each channel has up to five popular search results. Views are lifetime counts, not views gained in that period. Do not claim this represents the whole market or invent private analytics.` : '';

    return `Generate 3 unique YouTube video ideas based on this research data. ${scope}

=== RESEARCH DATA ===
Niche: ${nicheLabel(research.niche)}
Language: ${research.language}
Total Videos Analyzed: ${research.videoCount}
Average Views: ${research.averageViews}

=== TOP PERFORMING VIDEOS ===
${topVideos}

=== COMPETITOR ANALYSIS ===
${competitorSummary}

=== MARKET ANALYSIS ===
Market Summary: ${analysis.marketSummary.slice(0, 600)}
Successful Patterns: ${analysis.successfulPatterns.join(', ').slice(0, 600)}
Content Gaps: ${analysis.contentGaps.join(', ').slice(0, 600)}
Recommended Direction: ${analysis.recommendedDirection.slice(0, 600)}
Audience Profile: ${analysis.audienceProfile.slice(0, 600)}

=== REQUIREMENTS ===
Generate exactly 3 concise ideas. Use only a few words for each field and return valid complete JSON.
For each idea propose a clear viewer promise, a distinct hook and thumbnail concept. Treat unsupported search volume, CTR, retention or views as unknown, not measured data.
Each idea must be:
- Directly inspired by the research
- Supported only by videos present in the input; inspiredByVideos MUST contain actual 1-based video numbers from the list. The idea must share the specific topic of its referenced video, not merely the general niche. Do not fabricate a trend, forecast or search volume.
- Filling a SPECIFIC content gap
- Original (never copied from competitors)

Return valid JSON with this structure:
{
  "ideas": [
    {
      "id": 1,
      "title": "",
      "hook": "",
      "summary": "",
      "whyItWillWork": "",
      "targetEmotion": "",
      "viralScore": 0,
      "estimatedCTR": "",
      "estimatedRetention": "",
      "competition": "",
      "difficulty": "",
      "estimatedDuration": "",
      "thumbnailConcept": "",
      "thumbnailText": "",
      "searchKeywords": [],
      "targetAudience": "",
      "seriesPotential": 0,
      "contentGapUsed": "",
      "risks": [],
      "nextPossibleVideos": [],
      "inspiredByVideos": [],
      "patternUsed": "",
      "competitorWeakness": ""
    }
  ]
}`;
  }
}