import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { loadImages, loadVoiceover, saveImages, saveVoiceover } from '../src/lib/image-storage';
import type { VoiceoverResponse } from '../src/types';

test('audio and pictures survive independently and clearing one does not delete the other', async () => {
  const audio: VoiceoverResponse = { parts: [{ part: 1, text: 'hello', voice: 'x', language: 'en', audioPath: '', audioUrl: 'data:audio/mpeg;base64,AAAA', audioChunks: ['data:audio/mpeg;base64,BBBB'], format: 'mp3', size: 4 }], totalParts: 1, totalSize: 4, language: 'en', generatedAt: '' };
  const images = { images: [], totalImages: 0, sceneFrames: ['data:image/png;base64,AAAA'] };
  await saveImages('tab-a', images);
  await saveVoiceover('tab-a', audio);
  assert.deepEqual(await loadImages('tab-a'), images);
  assert.deepEqual(await loadVoiceover('tab-a'), audio);
  assert.equal(await loadVoiceover('tab-b'), null);
  await saveImages('tab-a', null);
  assert.equal(await loadImages('tab-a'), null);
  assert.deepEqual(await loadVoiceover('tab-a'), audio);
  await saveVoiceover('tab-a', null);
  assert.equal(await loadVoiceover('tab-a'), null);
});
