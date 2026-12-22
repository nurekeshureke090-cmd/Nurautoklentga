import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { appendHybridResult, confirmHybridSubmission, createFlowHybridJob, prepareHybridNext } from '../src/lib/flow-hybrid-job';
import { buildFlowResults } from '../src/lib/flow-media-results';
import { newStudioWork, saveStudioWork, loadStudioWork } from '../src/lib/unified-studio';

const video = (id: string) => ({ id, base64: 'YQ==', mimeType: 'video/webm', isVideo: true });
const image = (id: string) => ({ id, base64: 'Yg==', mimeType: 'image/png', isVideo: false });

test('send the next prompt after acceptance, without waiting for the previous video', () => {
  const initial = createFlowHybridJob('w', ['1-0', '1-1', '1-2', '1-3']);
  assert.deepEqual(initial.settings, { videoModel: 'Veo 3.1 - Lite', aspectRatio: '16:9', outputs: 1 });
  const first = prepareHybridNext(initial, 'w');
  if (first.action !== 'prepare') throw new Error('not prepared');
  assert.equal(first.id, '1-0'); assert.equal(first.mode, 'video');
  assert.equal(initial.inFlight, null);
  assert.equal(prepareHybridNext(first.job, 'w').action, 'pause');
  assert.throws(() => confirmHybridSubmission(first.job, 'w', '1-1'), /tasdiqlanmadi/);
  const firstAccepted = confirmHybridSubmission(first.job, 'w', first.id);
  const second = prepareHybridNext(firstAccepted, 'w');
  if (second.action !== 'prepare') throw new Error('not prepared');
  assert.equal(second.id, '1-1'); assert.equal(second.mode, 'video');
  const secondAccepted = confirmHybridSubmission(second.job, 'w', second.id);
  assert.equal(secondAccepted.accepted.length, 2);
  assert.equal(prepareHybridNext(firstAccepted, 'different').action, 'pause');
  assert.throws(() => createFlowHybridJob('x', ['1-0', '1-0']), /noto‘g‘ri/);
});

test('first three quarters are videos, remaining frames are images; round video count upward', () => {
  for (const [total, expectedVideoCount] of [[1, 1], [2, 2], [3, 3], [4, 3], [5, 4], [8, 6], [10, 8], [78, 59]]) {
    let job = createFlowHybridJob('w', Array.from({ length: total! }, (_, i) => `1-${i}`));
    assert.equal(job.videoCount, expectedVideoCount);
    for (let i = 0; i < total!; i++) {
      const next = prepareHybridNext(job, 'w');
      if (next.action !== 'prepare') throw new Error('not prepared');
      assert.equal(next.id, `1-${i}`);
      assert.equal(next.mode, i < expectedVideoCount! ? 'video' : 'image');
      job = confirmHybridSubmission(next.job, 'w', next.id);
    }
    assert.equal(prepareHybridNext(job, 'w').action, 'waiting');
  }
});

test('results can arrive out of order without overwriting saved work', async () => {
  const voice = { language: 'en' as const, voice: 'v', rate: 0, pitch: 0, volume: 0 };
  const old = newStudioWork('original', voice, 'style');
  old.media = Array.from({ length: 73 }, (_, i) => ({ id: `1-${i}`, base64: `image${i}`, mimeType: 'image/png', isVideo: false }));
  const snapshot = structuredClone(old);
  await saveStudioWork(old);
  let job = createFlowHybridJob('new-work', ['1-0', '1-1', '1-2', '1-3']);
  for (let i = 0; i < 4; i++) {
    const next = prepareHybridNext(job, 'new-work');
    if (next.action !== 'prepare') throw new Error('not prepared');
    if (i === 0) assert.throws(() => appendHybridResult(next.job, 'new-work', [], video(next.id)), /almashtirilmadi/);
    job = confirmHybridSubmission(next.job, 'new-work', next.id);
  }
  assert.throws(() => appendHybridResult(job, 'new-work', [], { ...image('1-3'), isVideo: true }), /mos emas/);
  assert.throws(() => appendHybridResult(job, 'wrong', [], image('1-3')), /almashtirilmadi/);
  let saved = appendHybridResult(job, 'new-work', [], image('1-3'));
  for (const id of ['1-2', '1-0', '1-1']) saved = appendHybridResult(saved.job, 'new-work', saved.media, video(id));
  assert.equal(prepareHybridNext(saved.job, 'new-work').action, 'complete');
  assert.throws(() => appendHybridResult(job, 'new-work', saved.media, video('1-0')), /almashtirilmadi/);
  const prompts = Array.from({ length: 4 }, (_, i) => ({ id: `1-${i}`, prompt: 'a', mode: 'image' as const }));
  const result = buildFlowResults(prompts, new Map(saved.media.map(m => [m.id, m])), null);
  assert.deepEqual(result.images[0]?.shots, ['data:video/webm;base64,YQ==', 'data:video/webm;base64,YQ==', 'data:video/webm;base64,YQ==', 'data:image/png;base64,Yg==']);
  assert.equal(result.orderVerified, false);
  assert.deepEqual(await loadStudioWork('original'), snapshot);
});
