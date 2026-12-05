import test from 'node:test';
import assert from 'node:assert/strict';
import { metadataFromFilename, metadataFromScript } from '../src/lib/upload-metadata';
import type { Script } from '../src/types';

test('filename metadata makes no claims about video content', () => {
  assert.deepEqual(metadataFromFilename('Ancient_Cities.mp4'), { title: 'Ancient Cities', description: '', tags: ['ancient', 'cities'] });
});
test('script metadata is derived only from supplied script and respects YouTube limits', () => {
  const script = { title: 'Ancient Cities', hook: 'What happened?', structure: [{ audio: 'Cities changed. Their walls remain.', content: 'summary' }] } as Script;
  const result = metadataFromScript(script);
  assert.equal(result.title, 'Ancient Cities');
  assert.equal(result.description, 'What happened?\n\nCities changed.');
  assert.deepEqual(result.tags, ['ancient', 'cities']);
});
