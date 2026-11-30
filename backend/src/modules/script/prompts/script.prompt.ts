import { type ResearchResult } from '../../research/research.types.js';
import { type AIAnalysisResponse } from '../../ai/ai.types.js';
import { type VideoIdea } from '../../video-ideas/video-ideas.types.js';

export class ScriptPromptBuilder {
  buildSystemPrompt(): string {
    return `You are a professional YouTube scriptwriter with 10+ years of experience.

You specialize in writing horror, suspense, and thriller scripts for YouTube.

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
    analysis: AIAnalysisResponse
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

    return `Create a detailed YouTube video script based on this data.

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
1. Write a complete video script for a LONG-FORM video: total spoken duration MUST be 10-15 minutes
2. Split the script into 12-16 parts (sections). Each part must be 45-90 seconds long when read aloud
3. Hook must be attention-grabbing (first 30 seconds)
4. Structure: intro → many story chapters → conclusion/outro (do NOT stop at 3 stories; use as many chapters as the duration requires)
5. CRITICAL — the "audio" field is the ACTUAL NARRATION TEXT that a voice-over actor reads aloud, word for word.
   It must be a full paragraph of 110-190 words. NEVER put sound-design or music notes there.
   Example of a WRONG value: "eerie whispering, low drone".
   Example of a CORRECT value: "The hospital had been closed for fourteen years, but the lights on the third floor were still on..."
6. The "content" field is a 1-2 sentence summary of what happens in that part (not read aloud)
7. The "visual" field is ONE detailed cinematic image prompt for that part (lighting, subject, mood, camera)
8. "durationSeconds" is your estimate of how many seconds the narration in that part takes (about words / 2.6)
9. Word count across all parts: 1500-2200 words of narration
10. Tone: Suspenseful, immersive, psychological dread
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
}