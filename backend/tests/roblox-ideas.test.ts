import test from 'node:test';
import assert from 'node:assert/strict';
import { VideoIdeaPromptBuilder } from '../src/modules/video-ideas/prompts/video-idea.prompt.js';
import { NICHE_CONFIGS } from '../src/modules/research/niches.config.js';

const analysis = { marketSummary: '', successfulPatterns: [], contentGaps: [], recommendedDirection: '', audienceProfile: '' } as any;
const research = (niche: string) => ({ niche, language: 'en', videoCount: 0, averageViews: 0, videos: [], competitors: [] }) as any;

test('Roblox niche asks for a playable idea with the game and a recording plan', () => {
  assert.equal(NICHE_CONFIGS.roblox?.name, 'Roblox Gaming');
  const prompt = new VideoIdeaPromptBuilder().buildUserPrompt(research('Roblox Gaming'), analysis);
  assert.match(prompt, /ROBLOX GAMEPLAY/);
  assert.match(prompt, /"robloxGame": ""/);
  assert.match(prompt, /"recordingPlan": \[\]/);
  const other = new VideoIdeaPromptBuilder().buildUserPrompt(research('Horror Stories'), analysis);
  assert.doesNotMatch(other, /ROBLOX|robloxGame/);
});
