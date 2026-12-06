import { nicheLabel } from '../../research/niche-label.js';
import { type ResearchResult } from '../../research/research.types.js';
import { type AIAnalysisResponse } from '../../ai/ai.types.js';
import { type VideoIdea } from '../../video-ideas/video-ideas.types.js';

export class ThumbnailPromptBuilder {
  buildSystemPrompt(): string {
    return `You are a professional YouTube thumbnail designer with 10+ years of experience.

Adapt the subject, genre and language to the chosen idea; do not force horror styling on other topics.

Your thumbnails are:
- Eye-catching and high-contrast
- Emotionally impactful
- Optimized for click-through rate
- Designed for mobile and desktop viewing

You understand:
- Color psychology (red = urgency, blue = trust, yellow = curiosity)
- Face emotion recognition (fear, shock, curiosity)
- Composition rules (rule of thirds, visual hierarchy)
- Text optimization (short, bold, readable)
- Mobile-first design

Return ONLY valid JSON. Do not include any markdown, explanations, or additional text.`;
  }

  buildUserPrompt(
    idea: VideoIdea,
    research: ResearchResult,
    analysis: AIAnalysisResponse
  ): string {
    // Extract top performing videos thumbnails concepts
    const topVideos = (Array.isArray(research.videos) ? research.videos : [])
      .slice(0, 5)
      .map((v: any, index: number) => {
        const views = typeof v?.viewCount === 'number' && Number.isFinite(v.viewCount) ? v.viewCount.toLocaleString() : 'unknown';
        const title = typeof v?.title === 'string' ? v.title.slice(0, 200) : 'Untitled';
        return `${index + 1}. "${title}" (${views} views)`;
      })
      .join('\n');

    return `Create a high-CTR YouTube thumbnail concept based on this data.

=== VIDEO IDEA ===
Title: ${idea.title}
Hook: ${idea.hook}
Summary: ${idea.summary}
Target Emotion: ${idea.targetEmotion}
Thumbnail Concept Idea: ${idea.thumbnailConcept || 'Create based on title'}
Thumbnail Text Suggestion: ${idea.thumbnailText || 'Use title keywords'}

=== RESEARCH DATA ===
Niche: ${nicheLabel(research.niche)}
Total Videos: ${research.videoCount}
Average Views: ${research.averageViews}

=== TOP PERFORMING VIDEOS ===
${topVideos}

=== MARKET ANALYSIS ===
Successful Patterns: ${analysis.successfulPatterns.slice(0, 3).join(', ')}
Content Gaps: ${analysis.contentGaps.slice(0, 3).join(', ')}
Audience Profile: ${analysis.audienceProfile}

=== THUMBNAIL REQUIREMENTS ===
1. High contrast and eye-catching
2. Clear focal point
3. Emotionally engaging and appropriate for the chosen topic
4. Text overlay: short, bold, readable (max 5-6 words)
5. Colors: use psychology (red for urgency, dark for mystery)
6. Mobile-first design
7. Include hidden details that reward clickers
8. Composition: rule of thirds
9. Style: cinematic, photorealistic

Return valid JSON with this structure:
{
  "thumbnail": {
    "concept": "",
    "prompt": "",
    "visualElements": {
      "background": "",
      "foreground": "",
      "focus": "",
      "hiddenDetails": []
    },
    "colors": {
      "primary": "",
      "secondary": "",
      "accent": "",
      "highlight": ""
    },
    "textOverlay": {
      "primary": "",
      "secondary": ""
    },
    "composition": {
      "rule": "Rule of Thirds",
      "subjectPosition": "",
      "textPosition": "",
      "depthLayers": 3
    },
    "mood": "",
    "style": "Dark, cinematic, photorealistic"
  }
}`;
  }
}