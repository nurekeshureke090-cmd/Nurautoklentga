import { type VideoIdea, type ScoredIdea } from './video-ideas.types.js';
import { type ResearchResult } from '../research/research.types.js';
import { type AIAnalysisResponse } from '../ai/ai.types.js';

export class VideoIdeaScorer {
  scoreIdeas(
    ideas: VideoIdea[],
    research: ResearchResult,
    analysis: AIAnalysisResponse
  ): ScoredIdea[] {
    return ideas.map((idea) => {
      const scoreBreakdown = {
        viralPotential: this.calculateViralPotential(idea, research),
        competitionGap: this.calculateCompetitionGap(idea, analysis),
        audienceFit: this.calculateAudienceFit(idea, analysis),
        originality: this.calculateOriginality(idea, research),
        executionFeasibility: this.calculateExecutionFeasibility(idea),
      };

      const score = Object.values(scoreBreakdown).reduce((a, b) => a + b, 0) / 5;

      return {
        ...idea,
        score: Math.round(score),
        scoreBreakdown,
      };
    });
  }

  private calculateViralPotential(idea: VideoIdea, research: ResearchResult): number {
    let score = 0;
    
    let totalViews = 0;
    let count = 0;
    for (const idx of idea.inspiredByVideos) {
      if (research.videos[idx - 1]) {
        totalViews += research.videos[idx - 1].viewCount;
        count++;
      }
    }
    const avgViews = count > 0 ? totalViews / count : 0;
    
    if (avgViews > 500000) score += 40;
    else if (avgViews > 200000) score += 30;
    else if (avgViews > 100000) score += 20;
    else score += 10;
    
    score += (idea.viralScore / 100) * 30;
    
    if (idea.competition === 'Low') score += 20;
    else if (idea.competition === 'Medium') score += 10;
    else score += 5;
    
    score += (idea.seriesPotential / 10) * 10;
    
    return Math.min(score, 100);
  }

  private calculateCompetitionGap(idea: VideoIdea, analysis: AIAnalysisResponse): number {
    let score = 50;
    
    if (analysis.contentGaps) {
      const gapsUsed = analysis.contentGaps.filter(gap => 
        idea.contentGapUsed.toLowerCase().includes(gap.toLowerCase()) ||
        gap.toLowerCase().includes(idea.contentGapUsed.toLowerCase())
      );
      score += gapsUsed.length * 15;
    }
    
    if (idea.competition === 'Low') score += 20;
    else if (idea.competition === 'Medium') score += 10;
    
    if (idea.nextPossibleVideos.length >= 3) score += 10;
    
    return Math.min(score, 100);
  }

  private calculateAudienceFit(idea: VideoIdea, analysis: AIAnalysisResponse): number {
    let score = 50;
    
    if (analysis.audienceProfile) {
      const audienceKeywords = analysis.audienceProfile.toLowerCase().split(' ');
      const ideaAudience = idea.targetAudience.toLowerCase();
      
      const matches = audienceKeywords.filter(word => 
        word.length > 3 && ideaAudience.includes(word)
      );
      score += Math.min(matches.length * 5, 30);
    }
    
    const retention = parseFloat(idea.estimatedRetention);
    if (retention >= 70) score += 10;
    else if (retention >= 60) score += 5;
    
    const ctr = parseFloat(idea.estimatedCTR);
    if (ctr >= 8) score += 10;
    else if (ctr >= 5) score += 5;
    
    return Math.min(score, 100);
  }

  private calculateOriginality(idea: VideoIdea, research: ResearchResult): number {
    let score = 50;
    
    const existingTitles = research.videos.map((v: any) => v.title.toLowerCase());
    const titleWords = idea.title.toLowerCase().split(' ');
    const commonWords = existingTitles.filter(title => 
      titleWords.some(word => word.length > 3 && title.includes(word))
    );
    
    if (commonWords.length === 0) score += 30;
    else if (commonWords.length < 3) score += 15;
    else score += 5;
    
    if (idea.contentGapUsed.length > 10) score += 10;
    if (idea.hook && idea.hook.length > 30) score += 10;
    
    return Math.min(score, 100);
  }

  private calculateExecutionFeasibility(idea: VideoIdea): number {
    let score = 50;
    
    if (idea.difficulty === 'Easy') score += 30;
    else if (idea.difficulty === 'Medium') score += 15;
    else score += 5;
    
    if (idea.risks.length === 0) score += 10;
    else if (idea.risks.length <= 2) score += 5;
    
    const durationMatch = idea.estimatedDuration.match(/(\d+)/);
    if (durationMatch) {
      const duration = parseInt(durationMatch[1]);
      if (duration >= 8 && duration <= 20) score += 10;
      else if (duration >= 5 && duration <= 25) score += 5;
    }
    
    return Math.min(score, 100);
  }
}