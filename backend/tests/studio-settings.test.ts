import test from 'node:test';
import assert from 'node:assert/strict';
import { ScriptPromptBuilder } from '../src/modules/script/prompts/script.prompt.js';
import { ScriptRequestSchema } from '../src/modules/script/script.types.js';
import { ImageGenerationSchema } from '../src/modules/image/image.types.js';
import { ImageService } from '../src/modules/image/image.service.js';

test('studio duration and language are validated and appear in both script prompts', () => {
  const idea = { title: 'A story', hook: '', summary: '' } as any;
  const research = { videos: [], competitors: [] } as any;
  const analysis = { successfulPatterns: [], contentGaps: [] } as any;
  const prompt = new ScriptPromptBuilder();
  assert.match(prompt.buildUserPrompt(idea, research, analysis, 7, 'uz'), /7 minutes/);
  assert.match(prompt.buildUserPrompt(idea, research, analysis, 7, 'uz'), /narration in uz/);
  assert.match(prompt.buildFreePrompt(idea, research, analysis, 7, 'uz'), /1015 words/);
  assert.match(prompt.buildFreePrompt(idea, research, analysis, 7, 'uz'), /language uz/);
  const input = { idea, research: { niche: 'history', language: 'en', videoCount: 1, averageViews: 1, videos: [{ title: 'title', viewCount: 1 }] }, analysis: {} };
  assert.equal(ScriptRequestSchema.safeParse({ ...input, durationMinutes: 21 }).success, false);
  assert.equal(ScriptRequestSchema.safeParse({ ...input, durationMinutes: 7, language: 'uz' }).success, true);
  assert.equal(ImageGenerationSchema.safeParse({ secondsPerShot: 1 }).success, false);
  assert.equal(ImageGenerationSchema.safeParse({ secondsPerShot: 3.5 }).success, true);
});

test('image plan uses measured seconds and respects density and per-part limits', async () => {
  const service = new ImageService({} as any);
  (service as any).writePromptsWithAI = async () => new Map();
  const request = { script: { structure: [{ part: 1, durationSeconds: 35, visual: 'castle' }] }, research: {}, analysis: {} } as any;
  assert.equal((await service.generatePrompts({ ...request, secondsPerShot: 3.5 })).prompts.length, 10);
  assert.equal((await service.generatePrompts({ ...request, secondsPerShot: 7 })).prompts.length, 5);
  assert.equal((await service.generatePrompts({ ...request, script: { structure: [{ part: 1, durationSeconds: 300, visual: 'castle' }] }, secondsPerShot: 3.5 })).prompts.length, 24);
});
