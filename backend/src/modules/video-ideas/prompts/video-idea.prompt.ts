import { isRobloxNiche, nicheLabel } from '../../research/niche-label.js';
import { type ResearchResult } from '../../research/research.types.js';
import { type AIAnalysisResponse } from '../../ai/ai.types.js';

/** Average views per day since publish (at least one day). */
export function viewsPerDay(views: number, publishedAt: string, now = Date.now()): number {
  const t = Date.parse(publishedAt);
  if (!Number.isFinite(t)) return 0;
  return Math.round(views / Math.max(1, (now - t) / 86_400_000));
}

/** "4.2x its channel average" when the channel average is known. */
export function outlierLabel(video: { viewCount: number; channelId: string }, research: Pick<ResearchResult, 'competitors'>): string {
  const avg = research.competitors?.find((c) => c.channelId === video.channelId)?.averageViews ?? 0;
  if (!avg || avg <= 0) return 'channel average unknown';
  return `${(video.viewCount / avg).toFixed(1)}x its channel average`;
}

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

VIEWS AND MONETIZATION (the channel's main goal is views that earn money):
- Prefer OUTLIER topics: a video whose views are several times its channel's average proves demand beyond that channel's subscribers; topics many channels covered with average results are saturated
- Prefer fast topics: high views per day since publish beat old lifetime totals
- Evergreen beats news: a documentary that keeps getting search and suggested traffic for years earns more than a one-week trend
- Long-form 10-20 minutes so mid-roll ads can run; say how the story sustains that length
- Advertiser-friendly: no gore, graphic violence or shock wording in title/thumbnail (limited ads = little revenue)
- Name the monetization angle (e.g. finance/economics/collapse/mystery angles attract higher-paying ads) only when it honestly fits the research
- Plan a series: an idea that leads to 3+ follow-up videos keeps viewers on the channel

SUBNISHA & FORMAT DISCOVERY RULES (Baki Framework):
- Always narrow down through the funnel: Direction (Yo'nalish) -> Niche (Nisha) -> Subniche (Subnisha) -> Format. Never propose a generic broad topic (e.g., "history" or "Roblox").
- A real subniche is a repeatable format appearing across multiple small channels (ideally 2-4 competitors, max ~15). Small channels getting 7x-100x views vs subscribers prove active demand.
- Evaluate channels via 3 numbers: views-to-subscribers ratio, VPH (views/hour), and outlier multiplier (x vs channel average). Do NOT rely on vidIQ's search-volume/competition score (browse/suggested niches depend on CTR & retention, not search score).
- Check channel Videos in 3 sorts: Latest (consistency across last 10 uploads), Popular (recent hits vs old), Oldest (true SUBNICHE AGE = first video in this format, not channel creation date).
- Prefer "This month" search evidence and Google Trends (US / target country, 90 days or 12 months, "YouTube Search" not "Web Search"; ignore 0 for brand-new subniches and trust recent small-channel views instead).
- Classify each idea's lifecycle as "Hype" (2-4 month peak for fast launch) or "Evergreen" (slow start, long-term compounding revenue).
- Flag red flags honestly in risks/riskNote: one-hit virals without consistency, dead top channels (possible demonetization), hundreds of competitors, public Telegram/YouTube niche lists that saturate immediately, and reused content without original transformation.
- Follow "take the MECHANIC, not the copy": adapt the proven format/structure/title template to a fresh subject, angle, character, or language instead of cloning competitors.
- Proven cross-niche title templates you may adapt:
  1. "[Subject] Warned Us About [Topic]..., But Nobody Listened"
  2. "The Most [Adjective] [Person/Place] in [Field] History"
  3. "I Built a Secret [Shelter] Inside a [Place] for [Duration] of [Disaster]"
  4. "[Event] [Year]: [One-line intrigue] | Real [Format]"
  5. "[Shocking event]... [Time later unexpected twist]"
  6. "What Happened in This [Game/Topic] Was REAL..."
  7. "[Subject]: '[Bold claim]!' -> Result: [Unexpected consequence]"
  8. "[Subject]: All [N] [Events] Ranked & Explained"
- Give honest RPM/goal guidance using: required monthly views = (income goal / RPM) * 1000, noting that Made-for-Kids animation/gaming has significantly lower RPM.

Return ONLY valid JSON. Do not include any markdown, explanations, or additional text.`;
  }

  buildUserPrompt(
    research: ResearchResult,
    analysis: AIAnalysisResponse
  ): string {
    const topVideos = research.videos
      .slice(0, 10)
      .map((v, index) => `Video ${index + 1}: "${v.title.slice(0, 200)}" (${v.viewCount.toLocaleString()} lifetime views, ~${viewsPerDay(v.viewCount, v.publishedAt).toLocaleString()} views/day, ${outlierLabel(v, research)}, published ${v.publishedAt})`)
      .join('\n');

    const competitorSummary = research.competitors
      .slice(0, 10)
      .map((c) => `Channel: ${c.channelName}\n  - Avg Views: ${c.averageViews}\n  - Upload Frequency: ${c.uploadFrequency}`)
      .join('\n\n');
    const scope = research.source === 'channel'
      ? 'This is the user’s channel data, not a market or competitor study. Do not claim to know competitors or wider trends. Match the language of the video titles.'
      : research.sampling ? `This is a biased public search sample of ${research.sampling.channelCount} channels, published from ${research.sampling.publishedAfter} to ${research.sampling.publishedBefore}; each channel has up to 8 matching videos from its latest 50 uploads, not necessarily its most popular videos. Views are lifetime counts, not views gained in that period. Do not claim this represents the whole market or invent private analytics.` : '';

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

${research.niche === 'entire_history' ? `=== NICHE FORMAT ===
This niche is won by illustrated 2D cartoon history explainers with colourful maps (Historically, Knowledgia, Fun History, History in Minutes). Proven title shapes: "The ENTIRE History of <empire/country/people>", "The History of <X> in <N> Minutes", "<X>: from <year> to <year>". Thumbnail: a cartoon character or colourful map plus huge bold text.

` : ''}${isRobloxNiche(research.niche) ? `=== NICHE FORMAT: ROBLOX GAMEPLAY ===
The creator will PLAY and SCREEN-RECORD this video himself, then the site edits it automatically (cuts, zooms, captions, live commentary). So every idea must be something one player can actually record in a normal Roblox session, no paid game passes, no exploits, no other famous YouTubers needed.
Pick the specific Roblox game (experience) that is hot in the TOP PERFORMING VIDEOS list (highest views/day and outliers first), and a concrete challenge or angle in that game. Proven title shapes from Roblox channels: "Roblox but <twist>", "I Survived <N> Days in <game>", "<game> but I <challenge>", "I Became the <role> in <game>", "Beating <game> with <restriction>", "<N> Ways to <goal> in <game>", "I Tried <game>'s Hardest <mode>". Titles are short, ALL-CAPS on one key word, with a curiosity gap; thumbnails show the Roblox avatar with a big reaction face, one bright object, 1-3 words.
Also fill these two extra fields for each idea:
- "robloxGame": the exact game name as players search it.
- "recordingPlan": 4-7 short steps telling the player exactly what to record in order (the hook moment first, then escalation, a fail/funny moment, the payoff), each step one sentence.
Advertiser-friendly only: no gambling/robux scams, no scary gore, family-safe language (Roblox audience is young), so the video can be monetized.

` : ''}=== REQUIREMENTS ===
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
      "competitorWeakness": "",
      "direction": "broad category (Yo'nalish)",
      "niche": "narrower topic (Nisha)",
      "subniche": "specific repeatable format (Subnisha)",
      "formatType": "video structure, duration & visual look",
      "topicLifecycle": "Hype or Evergreen",
      "monetizationRisk": "Low or Medium or High",
      "riskNote": "demonetization, reused-content or saturation warning if any",
      "validationChecklist": ["2-4 concise checks: Latest/Popular/Oldest, This month, Google Trends YouTube Search"],
      "rpmEstimateNote": "short RPM & monthly views note (note Made for Kids if applicable)",
      "crossNicheTwists": ["2 concise mechanic-not-copy twists for other subjects/languages"]${isRobloxNiche(research.niche) ? ',\n      "robloxGame": "",\n      "recordingPlan": []' : ''}
    }
  ]
}`;
  }
}