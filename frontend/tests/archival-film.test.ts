import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyFilmLook, dissolveOpacity, filmGrade, filmLookForNiche, kenBurns, scratches } from '../src/lib/archival-film';

test('archival film look is deterministic per frame so preview and export match', () => {
  assert.equal(kenBurns(12, 120, 3), kenBurns(12, 120, 3));
  assert.equal(filmGrade(40), filmGrade(40));
  assert.deepEqual(scratches(77), scratches(77));
  assert.notEqual(kenBurns(0, 120, 0), kenBurns(119, 120, 0));
});

test('studio film look is on by default except for 2D animation, and the user switch wins', () => {
  assert.equal(filmLookForNiche('entire_history'), 'explainer');
  assert.equal(filmLookForNiche('history'), 'archival-film');
  assert.equal(filmLookForNiche('vault_verse'), undefined);
  assert.equal(filmLookForNiche('vault_verse', true), 'archival-film');
  assert.equal(filmLookForNiche('entire_history', false), undefined);
  assert.deepEqual(applyFilmLook([{ num: 1 }], 'archival-film'), [{ num: 1, look: 'archival-film' }]);
  assert.deepEqual(applyFilmLook([{ num: 1 }], undefined), [{ num: 1 }]);
});

test('dissolve fades in over the previous shot and only fades out when nothing follows', () => {
  assert.equal(dissolveOpacity(0, 100, 12, 0), 0);
  assert.equal(dissolveOpacity(6, 100, 12, 0), 0.5);
  assert.equal(dissolveOpacity(99, 100, 12, 0), 1);
  assert.equal(dissolveOpacity(97, 100, 12, 6), 0.5);
});

test('film grade keeps the picture in full colour (no heavy sepia, no desaturation)', () => {
  for (const frame of [0, 17, 90]) {
    const grade = filmGrade(frame);
    const sepia = Number(/sepia\(([\d.]+)\)/.exec(grade)?.[1] ?? 0);
    const saturate = Number(/saturate\(([\d.]+)\)/.exec(grade)?.[1] ?? 1);
    assert.ok(sepia <= 0.15, grade);
    assert.ok(saturate >= 1, grade);
    assert.doesNotMatch(grade, /grayscale/);
  }
});

test('camera changes every ~4 s inside one image (different move + punch per beat)', async () => {
  const { cameraBeatCount, cameraBeatAt, cameraBeatMove, beatFlash, embers } = await import('../src/lib/archival-film');
  const fps = 30;
  assert.equal(cameraBeatCount(12 * fps, fps), 3);
  assert.equal(cameraBeatCount(2 * fps, fps), 1);
  assert.equal(cameraBeatAt(0, 360, fps).beat, 0);
  assert.equal(cameraBeatAt(125, 360, fps).beat, 1);
  assert.equal(cameraBeatAt(359, 360, fps).beat, 2);
  // Deterministic for preview/export parity.
  assert.equal(cameraBeatMove(200, 360, fps, 4), cameraBeatMove(200, 360, fps, 4));
  // The move at the end of beat 0 differs from the move at the start of beat 1.
  assert.notEqual(cameraBeatMove(119, 360, fps, 0), cameraBeatMove(120, 360, fps, 0));
  // Beat 2 change gets a warm flash, beat 0 never does.
  assert.ok(beatFlash(240, 360, fps) > 0);
  assert.equal(beatFlash(0, 360, fps), 0);
  const e = embers(50);
  assert.equal(e.length, 18);
  assert.deepEqual(e, embers(50));
  for (const p of e) assert.ok(p.opacity >= 0 && p.opacity <= 1);
});

test('entire_history uses the clean explainer look with date labels from the narration', async () => {
  const { beatLabel, applyBeatLabels } = await import('../src/lib/archival-film');
  assert.equal(filmLookForNiche('entire_history'), 'explainer');
  assert.equal(beatLabel('Around the year 1177 BC, the world'), '1177 BC');
  assert.equal(beatLabel('In 1982, divers found'), '1982');
  assert.equal(beatLabel('in the 1400s'), '1400s');
  assert.equal(beatLabel('the 3rd century BC'), '3rd CENTURY BC');
  assert.equal(beatLabel('ten tons of copper'), undefined);
  const out = applyBeatLabels([
    { voiceText: 'By 1200 BC', look: 'explainer' as const },
    { voiceText: 'still 1200 BC', look: 'explainer' as const },
    { voiceText: 'In 1982', look: 'archival-film' as const },
  ]);
  assert.deepEqual(out.map((f) => (f as { label?: string }).label), ['1200 BC', undefined, undefined]);
});
