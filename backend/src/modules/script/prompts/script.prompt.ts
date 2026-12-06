import { type ResearchResult } from '../../research/research.types.js';
import { type AIAnalysisResponse } from '../../ai/ai.types.js';
import { type VideoIdea } from '../../video-ideas/video-ideas.types.js';

export class ScriptPromptBuilder {
  buildSystemPrompt(): string {
    return `You are a professional YouTube scriptwriter with 10+ years of experience.

Adapt to the subject and language of the selected idea. Do not invent historical facts or claims about competitors.

Your scripts are:
- Immersive and engaging
- Data-driven (based on viewer retention patterns)
- Optimized for watch time
- Emotionally impactful

You understand:
- YouTube retention curves
- Hook optimization
- Story pacing
- Visual storytelling
- Audio design
- Engagement triggers

Return ONLY valid JSON. Do not include any markdown, explanations, or additional text.`;
  }

  buildUserPrompt(
    idea: VideoIdea,
    research: ResearchResult,
    analysis: AIAnalysisResponse,
    durationMinutes?: number,
    language?: string
  ): string {
    // Extract top performing videos
    const topVideos = research.videos
      .slice(0, 5)
      .map((v: any, index: number) => {
        const views = v.viewCount.toLocaleString();
        return `${index + 1}. "${v.title}" (${views} views) - ${v.duration || 'N/A'}`;
      })
      .join('\n');

    // Extract competitor insights
    const competitorInsights = (research.competitors ?? [])
      .map((c) => 
        `- ${c.channelName}: Avg ${c.averageViews} views, ${c.uploadFrequency}, ${c.totalVideos} videos`
      )
      .join('\n');

    const scope = research.source === 'channel' ? 'This is the user’s own channel, not a market or competitor study. Do not invent competitor findings.' : 'Do not invent research evidence.';
    return `Create a detailed YouTube video script based on this data. ${scope}
${language ? `Write in the requested language ${language}, even if the idea title is in another language.` : "Match the language of the chosen idea."} For factual subjects distinguish uncertainty and do not invent facts.

=== VIDEO IDEA ===
Title: ${idea.title}
Hook: ${idea.hook}
Summary: ${idea.summary}
Target Emotion: ${idea.targetEmotion}
Estimated Duration: ${idea.estimatedDuration}
Target Audience: ${idea.targetAudience}

=== RESEARCH DATA ===
Niche: ${research.niche}
Total Videos Analyzed: ${research.videoCount}
Average Views: ${research.averageViews}
Average Likes: ${research.averageLikes}
Average Comments: ${research.averageComments}

=== TOP PERFORMING VIDEOS ===
${topVideos}

=== COMPETITOR INSIGHTS ===
${competitorInsights}

=== MARKET ANALYSIS ===
Successful Patterns: ${analysis.successfulPatterns.slice(0, 3).join(', ')}
Content Gaps: ${analysis.contentGaps.slice(0, 3).join(', ')}
Recommended Direction: ${analysis.recommendedDirection}
Audience Profile: ${analysis.audienceProfile}

=== SCRIPT REQUIREMENTS ===
${language ? `Write all spoken narration in ${language}.` : ""}
1. Open with a specific attention-grabbing hook, a clear promise and stakes appropriate to the topic. Deliver the promise; use short transitions and occasional relevant shifts in perspective without inventing evidence. Avoid unsupported claims about guaranteed retention or performance. Write a complete video script targeting ${durationMinutes ? `${durationMinutes} minutes` : "10-15 minutes"} of spoken narration; do not pad or truncate the narration.
2. Split the script into coherent parts, each roughly 30-90 seconds when read aloud
3. Hook must be attention-grabbing (first 30 seconds)
4. Structure: intro → many story chapters → conclusion/outro (do NOT stop at 3 stories; use as many chapters as the duration requires)
5. CRITICAL — the "audio" field is the ACTUAL NARRATION TEXT that a voice-over actor reads aloud, word for word.
   It must be a complete spoken paragraph appropriate for that part. NEVER put sound-design or music notes there.
   Example of a WRONG value: "eerie whispering, low drone".
   Example of a CORRECT value: "The hospital had been closed for fourteen years, but the lights on the third floor were still on..."
6. The "content" field is a 1-2 sentence summary of what happens in that part (not read aloud)
7. The "visual" field is ONE detailed cinematic image prompt for that part (lighting, subject, mood, camera)
8. "durationSeconds" is your estimate of how many seconds the narration in that part takes (about words / 2.6)
9. Aim for ${durationMinutes ? `approximately ${Math.round(durationMinutes * 145)} words` : "1500-2200 words"} of narration; actual speech duration may differ.
10. Choose a tone that fits the selected topic, not necessarily horror
11. Include production tips

Return valid JSON with this structure:
{
  "script": {
    "title": "",
    "hook": "",
    "structure": [
      {
        "part": 1,
        "timecode": "0:00 - 1:05",
        "type": "intro",
        "content": "",
        "visual": "",
        "audio": "",
        "tone": "",
        "durationSeconds": 65
      }
    ],
    "metadata": {
      "totalDuration": "",
      "wordCount": 0,
      "estimatedWordsPerMinute": 0,
      "tone": "",
      "difficulty": "",
      "productionTips": []
    }
  }
}`;
  }
  buildFreePrompt(idea: VideoIdea, research: ResearchResult, analysis: AIAnalysisResponse, durationMinutes?: number, language?: string): string {
    const titles = research.videos.slice(0, 5).map((v) => v.title.slice(0, 120)).join('; ');
    const scope = research.source === 'channel' ? 'These are the user’s own videos, not competitors or a market study.' : '';
    return `Write a complete original YouTube voiceover script, using ${language ? `the language ${language}` : "the language of the chosen title"}. ${scope}
Topic: ${idea.title.slice(0, 200)}
Hook: ${(idea.hook || '').slice(0, 300)}
Summary: ${(idea.summary || '').slice(0, 400)}
Video titles for context: ${titles}
Direction: ${(analysis.recommendedDirection || '').slice(0, 300)}
For historical topics, do not invent facts; acknowledge uncertainty. Start with a compelling specific hook, a clear promise and appropriate stakes. Deliver the promise; use natural changes of perspective without inventing facts. Build a clear beginning, middle and ending with concrete details supported by evidence, natural transitions and no filler. Do not copy video titles or invent quotations or events. ${durationMinutes ? `Aim for approximately ${Math.round(durationMinutes * 145)} words for ${durationMinutes} minutes, if the service allows.` : "180-250 words total."} Return only the exact spoken narration as plain text in 3 or 4 paragraphs. No JSON, headings, quotation marks, directions, sound effects, or explanations.`;
  }

}