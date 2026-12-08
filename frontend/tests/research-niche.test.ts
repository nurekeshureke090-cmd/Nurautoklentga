import assert from 'node:assert/strict';
import { test } from 'node:test';
import { researchMatchesNiche, researchNicheId, researchNicheLabel } from '../src/lib/research-niche';
import type { ResearchResult } from '../src/types';

const existing = (niche: string) => ({ niche }) as ResearchResult;

test('research results from the API and older sessions match dashboard niche IDs', () => {
  for (const [id, name] of Object.entries({ horror: 'Horror Stories', horror_espanol: 'Horror Español', war_stories: 'War Stories', history: 'Uncover History', entire_history: 'Full History Documentaries' })) {
    assert.equal(researchMatchesNiche(existing(name), id), true);
    assert.equal(researchMatchesNiche(existing(id), id), true);
    assert.equal(researchNicheId(name), id);
    assert.equal(researchMatchesNiche(existing(name), 'other'), false);
  }
  for (const name of ['2D Animation', 'vault_verse', 'Vault & Verse']) {
    assert.equal(researchMatchesNiche(existing(name), 'vault_verse'), true);
    assert.equal(researchNicheId(name), 'vault_verse');
    assert.equal(researchNicheLabel(name), '2D Animation');
  }
  assert.equal(researchNicheLabel('Uncover History'), 'Uncover History');
  assert.equal(researchMatchesNiche(null, 'history'), false);
});
