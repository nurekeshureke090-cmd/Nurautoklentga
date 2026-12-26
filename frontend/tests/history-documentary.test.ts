import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyHistoryDocumentaryPreset } from '../src/lib/history-documentary';

const sample = [
  { num: 1, prompt: 'Opening archival photograph of a historic leader', src: 'portrait.jpg', startSec: 0, durationSec: 6, sceneNum: 1, act: 'Hook', voiceText: 'The story begins in 1914.' },
  { num: 2, prompt: 'A detailed historical map of Europe with borders', src: 'map.jpg', startSec: 6, durationSec: 6, sceneNum: 2, act: 'Act 1', voiceText: 'The campaign began in 1915.' },
  { num: 3, prompt: 'Archival photograph of a city', src: 'city.jpg', startSec: 12, durationSec: 6, sceneNum: 2, act: 'Act 1', voiceText: 'The city changed.' },
  { num: 4, prompt: 'A general portrait in an old photograph', src: 'general.jpg', startSec: 18, durationSec: 6, sceneNum: 3, act: 'Act 2', voiceText: 'In 1916, a new leader arrived.' },
];

test('adds a title card once at the opening and chapter cards when the act changes', () => {
  const result = applyHistoryDocumentaryPreset(sample, 'The Great War');
  assert.deepEqual(result.map((frame) => frame.chapterCard?.title), ['The Great War', 'Act 1', undefined, 'Act 2']);
  assert.equal(result[0]?.chapterCard?.eyebrow, 'A HISTORICAL DOCUMENTARY');
  assert.equal(result[1]?.chapterCard?.eyebrow, 'CHAPTER 01');
  assert.equal(result[3]?.chapterCard?.eyebrow, 'CHAPTER 02');
});

test('only explicit map prompts receive a schematic route overlay', () => {
  const result = applyHistoryDocumentaryPreset(sample);
  assert.equal(result[1]?.mapOverlay?.routeLabel, 'MOVEMENT SCHEMATIC');
  assert.equal(result[0]?.mapOverlay, undefined);
  assert.equal(result[2]?.mapOverlay, undefined);
});

test('portrait prompts receive an archival polaroid treatment and preserve timing/media', () => {
  const result = applyHistoryDocumentaryPreset(sample);
  assert.equal(result[0]?.polaroid?.caption, 'ARCHIVAL PHOTOGRAPH');
  assert.equal(result[3]?.polaroid?.side, 'right');
  assert.deepEqual(result.map(({ src, startSec, durationSec }) => [src, startSec, durationSec]), sample.map(({ src, startSec, durationSec }) => [src, startSec, durationSec]));
  assert.ok(result.every((frame) => frame.look === 'archival-film'));
});

test('does not invent a date label when narration has no date', () => {
  const result = applyHistoryDocumentaryPreset([
    { num: 1, prompt: 'An old room', src: 'room.jpg', startSec: 0, durationSec: 6, sceneNum: 1, voiceText: 'A long time ago.' },
  ]);
  assert.equal(result[0]?.label, undefined);
});
