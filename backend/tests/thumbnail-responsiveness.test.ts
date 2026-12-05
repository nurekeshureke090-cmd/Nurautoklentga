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
