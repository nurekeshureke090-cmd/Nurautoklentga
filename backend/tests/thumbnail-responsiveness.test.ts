import test from 'node:test';
import assert from 'node:assert/strict';
import { ThumbnailService } from '../src/modules/thumbnail/thumbnail.service.js';

test('thumbnail concept disables long provider rate-limit retries', async () => {
  let options: any;
  const client = { generateJSON: async (_system: string, _prompt: string, value: any) => {
    options = value;
    return { thumbnail: { concept: 'A concept', prompt: 'A castle', colors: {}, textOverlay: {}, visualElements: {}, composition: {} } };
  } };
  const service = new ThumbnailService(client as any);
  const data = { idea: { title: 'A story' }, research: { videos: [] }, analysis: { successfulPatterns: [], contentGaps: [] } } as any;
  const result = await service.generateThumbnail(data);
  assert.equal(options.retryRateLimit, false);
  assert.equal(result.thumbnail.prompt, 'A castle');
});

test('all server thumbnail concept routes anchor named brands without leaking them into unrelated topics', async () => {
  const captured: any[] = [];
  const service = new ThumbnailService({ generateJSON: async (_system: string, prompt: string, options: any) => {
    captured.push({ prompt, fallback: options.pollinationsPrompt.userPrompt });
    return { thumbnail: { concept: 'Concept', prompt: 'Scene', colors: {}, textOverlay: {}, visualElements: {}, composition: {} } };
  } } as any);
  const request = { idea: { title: 'The Entire History of Coca-Cola' }, research: { niche: 'vault_verse', videos: [] }, analysis: { successfulPatterns: [], contentGaps: [] } } as any;
  await service.generateThumbnail(request);
  for (const text of [captured[0].prompt, captured[0].fallback]) {
    assert.match(text, /Coca-Cola contour bottle/);
    assert.match(text, /red-and-white Coca-Cola label/);
    assert.match(text, /brand or product/i);
  }
  request.idea.title = 'The history of ancient Egypt';
  await service.generateThumbnail(request);
  assert.doesNotMatch(captured[1].prompt, /Coca-Cola/);
  assert.doesNotMatch(captured[1].fallback, /Coca-Cola/);
});
