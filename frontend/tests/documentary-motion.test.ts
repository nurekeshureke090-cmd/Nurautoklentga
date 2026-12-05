import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDocumentaryMotion, perspectiveBackground, perspectiveSweep } from '../src/lib/documentary-motion';
import { newStudioWork, saveStudioWork, loadStudioWork } from '../src/lib/unified-studio';
import 'fake-indexeddb/auto';

test('only selected timeline frames receive the effect without changing images or timing', () => {
  const input = [{ num: 1, src: 'a', startSec: 0, durationSec: 3.5 }, { num: 2, src: 'b', startSec: 3.5, durationSec: 4 }];
  const result = applyDocumentaryMotion(input, [2, 2, -1, 1.5]);
  assert.equal(result[0]?.motion, undefined);
  assert.equal(result[1]?.motion, 'perspective-sweep');
  assert.deepEqual(result.map(x => [x.src, x.startSec, x.durationSec]), input.map(x => [x.src, x.startSec, x.durationSec]));
  assert.equal('motion' in input[1]!, false);
});

test('perspective sweep is smooth, deterministic and confined to the shot duration', () => {
  const first = perspectiveSweep(0, 100), center = perspectiveSweep(49.5, 100), last = perspectiveSweep(99, 100);
  assert.match(first, /rotateY\(5\.000deg\)/);
  assert.match(center, /rotateY\(0\.000deg\)/);
  assert.match(last, /rotateY\(-5\.000deg\)/);
  assert.equal(perspectiveSweep(-100, 100), first);
  assert.equal(perspectiveSweep(200, 100), last);
  assert.notEqual(perspectiveBackground(0, 100), perspectiveBackground(99, 100));
  assert.ok(!perspectiveSweep(0, 1).includes('NaN'));
});

test('motion choices persist with the independent studio work', async () => {
  const work = newStudioWork('motion-test', { language: 'en', voice: 'v', rate: 0, volume: 0, pitch: 0 }, '');
  work.motionFrames = [1, 3];
  await saveStudioWork(work);
  assert.deepEqual((await loadStudioWork(work.id))?.motionFrames, [1, 3]);
});
