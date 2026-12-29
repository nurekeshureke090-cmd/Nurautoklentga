import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MASK_SIZE, maskInput, maskAlpha } from '../src/lib/docu/history-mask-core';
import { snapshotYears, snapshotName, historicalMapIntent } from '../src/lib/docu/historical-years';
import { projectHistoricalLayer, prepareHistoricalMaps } from '../src/lib/docu/historical-maps';

test('uses U2NetP channel-first normalization and validates shape', () => {
  const pixels = new Uint8ClampedArray(MASK_SIZE * MASK_SIZE * 4);
  pixels.fill(255);
  const input = maskInput(pixels);
  assert.equal(input.length, MASK_SIZE * MASK_SIZE * 3);
  assert.ok(Math.abs(input[0]! - (1 - 0.485) / 0.229) < 0.00001);
  assert.throws(() => maskInput(new Uint8ClampedArray(4)));
});
test('rejects unreliable masks and keeps strong silhouette alpha', () => {
  const n = MASK_SIZE * MASK_SIZE;
  assert.equal(maskAlpha(new Float32Array(n).fill(0.1)), null);
  assert.equal(maskAlpha(new Float32Array(n).fill(0.9)), null);
  const pixels = new Float32Array(n).fill(0.01);
  pixels.fill(0.96, n / 4, n * 3 / 4);
  const mask = maskAlpha(pixels);
  assert.ok(mask); assert.equal(mask[0], 0); assert.equal(mask[n/2], 255);
});
test('selects existing dates only, in narration order, with BCE support', () => {
  assert.deepEqual(snapshotYears('The map in 1914 and 1920.'), [1914,1920]);
  assert.deepEqual(snapshotYears('An approximate map in 1915.'), []);
  assert.deepEqual(snapshotYears('The empire in 323 BCE.'), [-323]);
  assert.equal(snapshotName(-323), 'world_bc323.geojson');
  assert.throws(() => snapshotName(1915));
  assert.equal(historicalMapIntent('The empire boundaries in 1492'), true);
});
const fixture = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { NAME: 'Test Kingdom', SUBJECTO: 'Test Kingdom', BORDERPRECISION: 1 }, geometry: { type: 'Polygon', coordinates: [[[3,44],[3,48],[8,48],[8,44],[3,44]]] } },
] };
test('projects source polygon and uses the source name, never invents borders', () => {
  const layer = projectHistoricalLayer(fixture, 1914, 'Test Kingdom in 1914', [-5,38,20,55]);
  assert.equal(layer.year, 1914);
  assert.equal(layer.shapes.length, 1);
  assert.equal(layer.shapes[0]!.name, 'Test Kingdom');
  assert.equal(layer.shapes[0]!.highlighted, true);
  assert.equal(layer.shapes[0]!.approximate, true);
  assert.ok(layer.shapes[0]!.d.startsWith('M'));
  assert.throws(() => projectHistoricalLayer({}, 1914, ''));
});
test('does not fabricate a dated map when a frame has no requested snapshot', async () => {
  const frame = { voiceText: 'An event in 1915', historyMapPhase: 'fill' };
  assert.deepEqual(await prepareHistoricalMaps([frame]), [frame]);
});
