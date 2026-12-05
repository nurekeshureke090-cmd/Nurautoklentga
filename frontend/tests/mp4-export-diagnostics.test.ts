import test from 'node:test';
import assert from 'node:assert/strict';
import { checkExportImages, formatMp4Error } from '../src/lib/mp4-export-diagnostics';

class FakeImage {
  static loaded: string[] = [];
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    FakeImage.loaded.push(value);
    if (value === 'pending') return;
    queueMicrotask(() => value === 'bad' ? this.onerror?.() : this.onload?.());
  }
  removeAttribute() {}
}

async function withImage(testFn: () => Promise<void>) {
  const original = globalThis.Image;
  // @ts-expect-error Tiny fake for the image load events used in these tests.
  globalThis.Image = FakeImage;
  FakeImage.loaded = [];
  try { await testFn(); } finally { globalThis.Image = original; }
}

test('preflight checks unique images without touching video or placeholders', async () => withImage(async () => {
  const signal = new AbortController().signal;
  await checkExportImages([{ num: 1, src: 'ok' }, { num: 2, src: 'ok' }, { num: 3, src: null }, { num: 4, src: 'data:video/mp4;base64,aaa' }], signal);
  assert.deepEqual(FakeImage.loaded, ['ok']);
}));

test('unreadable image reports its frame number without exposing URL', async () => withImage(async () => {
  await assert.rejects(checkExportImages([{ num: 13, src: 'bad' }], new AbortController().signal), /#13 rasmni ochib bo‘lmadi/);
}));

test('cancelling an in-flight preflight aborts without starting export', async () => withImage(async () => {
  const controller = new AbortController();
  const promise = checkExportImages([{ num: 1, src: 'pending' }], controller.signal);
  controller.abort();
  await assert.rejects(promise, { name: 'AbortError' });
}));

test('error details are useful but do not leak data or media URLs', () => {
  const out = formatMp4Error(new Error('Cannot decode data:audio/mpeg;base64,AAAA blob:https://example.test/secret https://example.test/file?token=secret'));
  assert.match(out, /Cannot decode/);
  assert.match(out, /720p/);
  assert.doesNotMatch(out, /AAAA|secret|example\.test/);
});
