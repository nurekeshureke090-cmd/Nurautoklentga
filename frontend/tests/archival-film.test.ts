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
  assert.equal(filmLookForNiche('entire_history'), 'archival-film');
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
