import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { applyCinematicCards, cinematicCardMotion } from '../src/lib/cinematic-card';
import { newStudioWork, saveStudioWork, loadStudioWork } from '../src/lib/unified-studio';

test('cards only overlay explicitly selected images, preserving source order, motion and timing', () => {
  const frames = [{ num: 1, src: 'image-a', startSec: 0, durationSec: 3, motion: 'perspective-sweep' }, { num: 2, src: 'image-b', startSec: 3, durationSec: 4 }, { num: 3, src: 'data:video/mp4;base64,xxx', startSec: 7, durationSec: 4 }];
  const result = applyCinematicCards(frames, [{target: 1, source: 2, side: 'right', style: 'light'}, {target: 2, source: 3, side: 'left', style: 'neon'}]);
  assert.deepEqual(result[0]?.card, {src: 'image-b', side:'right', style:'light'});
  assert.equal(result[1]?.card, undefined);
  assert.deepEqual(result.map(({num,src,startSec,durationSec}) => ({num,src,startSec,durationSec})), frames.map(({num,src,startSec,durationSec}) => ({num,src,startSec,durationSec})));
  assert.equal(result[0]?.motion, 'perspective-sweep');
  assert.equal('card' in frames[0]!, false);
});

test('zoom and opacity are bounded, deterministic, shot-relative and work for very short shots', () => {
  const start = cinematicCardMotion(0, 96, 24), middle = cinematicCardMotion(30, 96, 24), end = cinematicCardMotion(95, 96, 24);
  assert.equal(start.opacity, 0); assert.equal(end.opacity, 0);
  assert.equal(middle.opacity, 1); assert.equal(middle.scale, 1);
  for (const fps of [24, 30]) for (const frames of [1, 2, 10, 120]) for (let i = -1; i < frames + 1; i++) {
    const value = cinematicCardMotion(i, frames, fps);
    assert.ok(value.opacity >= 0 && value.opacity <= 1 && Number.isFinite(value.scale));
  }
});

test('card selections are stored per independent project and old works remain valid', async () => {
  const voice = { language: 'en' as const, voice:'v', rate:0, volume:0, pitch:0 };
  const a = newStudioWork('cards-a', voice, '');
  const b = newStudioWork('cards-b', voice, '');
  a.cinematicCards = [{target: 1, source: 2, side:'left', style:'neon'}];
  await saveStudioWork(a); await saveStudioWork(b);
  assert.deepEqual((await loadStudioWork(a.id))?.cinematicCards, a.cinematicCards);
  assert.equal((await loadStudioWork(b.id))?.cinematicCards, undefined);
});
