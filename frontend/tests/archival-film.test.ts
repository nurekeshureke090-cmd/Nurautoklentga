import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyFilmLook, filmGrade, filmLookForNiche, kenBurns, scratches } from '../src/lib/archival-film';

test('archival film look is deterministic per frame so preview and export match', () => {
  assert.equal(kenBurns(12, 120, 3), kenBurns(12, 120, 3));
  assert.equal(filmGrade(40), filmGrade(40));
  assert.deepEqual(scratches(77), scratches(77));
  assert.notEqual(kenBurns(0, 120, 0), kenBurns(119, 120, 0));
});

test('entire_history niche gets the film look; other niches stay unchanged', () => {
  assert.equal(filmLookForNiche('entire_history'), 'archival-film');
  assert.equal(filmLookForNiche('history'), undefined);
  assert.deepEqual(applyFilmLook([{ num: 1 }], 'archival-film'), [{ num: 1, look: 'archival-film' }]);
  assert.deepEqual(applyFilmLook([{ num: 1 }], undefined), [{ num: 1 }]);
});
