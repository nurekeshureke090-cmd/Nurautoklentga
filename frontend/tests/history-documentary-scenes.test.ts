import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sceneRole, placesIn, themeFromScript } from '../src/lib/docu/scene-planning';
import { isolateHistoryPortrait } from '../src/lib/docu/portrait-cutouts';

test('chooses shots by narration rather than a repeating cycle', () => {
  assert.equal(sceneRole('The border of France and Germany changed.'), 'map');
  assert.equal(sceneRole('The queen addressed the assembly.'), 'portrait');
  assert.equal(sceneRole('A letter was preserved.'), 'polaroid');
  assert.equal(sceneRole('A coin was discovered.'), 'card');
  assert.equal(sceneRole('Life in the village continued.'), 'archive');
});
test('matches complete country names and avoids historical aliases', () => {
  assert.deepEqual(placesIn('Prussia, Persia, Ottoman, germanya'), []);
  assert.equal(placesIn('Germany and France').length, 2);
});
test('locator maps only contain countries in this beat, with no inferred routes or factions', () => {
  const a = themeFromScript('France and Germany share a border.', 'World history of Japan');
  const b = themeFromScript('Japan is an island nation.', 'World history of France');
  assert.equal(a.locatorOnly, true);
  assert.deepEqual(a.locations?.map(x => x.label), ['Germany', 'France']);
  assert.deepEqual(b.locations?.map(x => x.label), ['Japan']);
  for (const t of [a, b]) {
    assert.deepEqual(t.lineA, []);
    assert.deepEqual(t.lineB, []);
    assert.deepEqual(t.front, []);
    assert.deepEqual(t.flags, []);
    assert.deepEqual(t.terra, []);
  }
});
function picture(bg: [number, number, number, number]) {
  const width = 40, height = 60, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    data.set(x > 10 && x < 30 && y > 7 && y < 54 ? [77, 64, 52, 255] : bg, (y * width + x) * 4);
  }
  return { data, width, height };
}
test('keys deliberate green background, leaving the silhouette', () => {
  const source = picture([0,255,0,255]);
  const result = isolateHistoryPortrait(source, true);
  assert.ok(result);
  assert.equal(result.data[3], 0);
  assert.equal(result.data[(30 * 40 + 20) * 4 + 3], 255);
  assert.equal(source.data[3], 255);
});
test('opaque archival photos are not passed off as cutouts', () => {
  assert.equal(isolateHistoryPortrait(picture([80,80,80,255]), true), null);
  assert.equal(isolateHistoryPortrait(picture([0,255,0,255]), false), null);
  assert.ok(isolateHistoryPortrait(picture([0,0,0,0]), false));
});
