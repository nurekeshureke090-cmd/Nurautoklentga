import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { projectIdentity, bindSelectedProject, isBoundProject } = createRequire(import.meta.url)('../../extension/flow-hybrid-project.js');

const one = 'https://flow.google.com/project/a1111111-1111-4111-8111-111111111111';
const two = 'https://flow.google.com/project/ba44dcd1-3c07-4f3a-8672-0a22b22edcdf';
test('requires the explicit existing Flow project rather than guessing a tab or opening a new project', () => {
  const tabs = [{ id: 10, status: 'complete', url: one }, { id: 11, status: 'complete', url: two }];
  assert.equal(bindSelectedProject(tabs), null);
  assert.equal(bindSelectedProject(tabs, 42), null);
  assert.equal(bindSelectedProject([{ id: 10, status: 'loading', url: one }], 10), null);
  assert.deepEqual(bindSelectedProject(tabs, 11), { tabId: 11, origin: 'https://flow.google.com', project: 'ba44dcd1-3c07-4f3a-8672-0a22b22edcdf' });
  assert.equal(bindSelectedProject([...tabs, tabs[0]], 10), null);
});

test('a pinned tab fails closed if it navigates, closes, changes project or becomes ambiguous', () => {
  const tab = { id: 10, status: 'complete', url: one };
  const binding = bindSelectedProject([tab], 10);
  assert.equal(isBoundProject(binding, tab), true);
  assert.equal(isBoundProject(binding, { ...tab, url: `${one}?view=grid#clip` }), true);
  assert.equal(isBoundProject(binding, { ...tab, url: two }), false);
  assert.equal(isBoundProject(binding, { ...tab, id: 11 }), false);
  assert.equal(isBoundProject(binding, { ...tab, status: 'loading' }), false);
  assert.equal(isBoundProject(binding, null), false);
});

test('only supported HTTPS project routes are eligible', () => {
  assert.ok(projectIdentity('https://labs.google/fx/ru/tools/flow/project/abcdef12'));
  for (const url of ['http://flow.google.com/project/abcdef12', 'https://flow.google.com.evil.test/project/abcdef12', 'https://user@flow.google.com/project/abcdef12', 'https://flow.google.com/', 'https://flow.google.com/project/', 'https://flow.google.com/project/abcdef12/edit']) assert.equal(projectIdentity(url), null);
});
