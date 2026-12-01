import assert from 'node:assert/strict';
import { test } from 'node:test';
import { researchMatchesNiche, researchNicheId } from '../src/lib/research-niche';
import type { ResearchResult } from '../src/types';

const existing = (niche: string) => ({ niche }) as ResearchResult;

test('research results from the API and older sessions match dashboard niche IDs', () => {
  for (const [id, name] of Object.entries({ horror: 'Horror Stories', horror_espanol: 'Horror Español', war_stories: 'War Stories', history: 'Uncover History' })) {
    assert.equal(researchMatchesNiche(existing(name), id), true);
    assert.equal(researchMatchesNiche(existing(id), id), true);
    assert.equal(researchNicheId(name), id);
    assert.equal(researchMatchesNiche(existing(name), 'other'), false);
  }
  assert.equal(researchMatchesNiche(null, 'history'), false);
});
