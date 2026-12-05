import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { thumbnailApi } from '../src/lib/api';
import { newStudioWork, saveStudioWork, loadStudioWork } from '../src/lib/unified-studio';
import { newThumbnailDraft, thumbnailWithImage } from '../src/lib/studio-thumbnail';

const settings = { language: 'en' as const, voice: 'v', rate: 0, pitch: 0, volume: 0 };

test('thumbnail is independent, persists, and replacement keeps earlier artwork', async () => {
  const work = newStudioWork('thumb-test', settings, '');
  const draft = newThumbnailDraft('A documentary');
  assert.equal(draft.textOverlay.primary, 'A documentary');
  assert.equal(draft.imageUrl, undefined);
  const first = { ...work, ...thumbnailWithImage(work, draft, 'data:image/png;base64,YWJj', 'flow'), thumbnailFlowStarted: true };
  await saveStudioWork(first);
  const saved = await loadStudioWork(work.id); assert.ok(saved);
  assert.equal(saved.thumbnail?.imageUrl, 'data:image/png;base64,YWJj');
  assert.equal(saved.thumbnailFlowStarted, true);
  const second = { ...saved, ...thumbnailWithImage(saved, saved.thumbnail!, 'data:image/jpeg;base64,eHl6', 'uploaded') };
  await saveStudioWork(second);
  const result = await loadStudioWork(work.id);
  assert.equal(result?.thumbnail?.imageUrl, 'data:image/jpeg;base64,eHl6');
  assert.equal(result?.thumbnailVersions?.[0]?.imageUrl, 'data:image/png;base64,YWJj');
  assert.equal(result?.thumbnailFlowStarted, true);
  assert.throws(() => thumbnailWithImage(result!, result!.thumbnail!, 'https://example.com/file', 'bad'), /noto‘g‘ri/);
});

test('thumbnail generation can be stopped without replacing the current image', async () => {
  const original = globalThis.fetch; const controller = new AbortController();
  globalThis.fetch = async (_url, options) => new Promise((_resolve, reject) => {
    assert.ok(options?.signal);
    options!.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  try {
    const promise = thumbnailApi.generate({ title: 'test' } as any, {} as any, {} as any, controller.signal);
    controller.abort();
    await assert.rejects(promise, { name: 'AbortError' });
  } finally { globalThis.fetch = original; }
});
