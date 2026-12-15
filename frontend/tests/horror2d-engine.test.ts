import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateUniqueCast } from '../src/lib/horror2d/cast';
import { buildCaptionWords, clampCamera, groupCaptions } from '../src/lib/horror2d/render';
import { mouthFromSamples } from '../src/lib/horror2d/lipsync';

const ROLES = [
  { id: 'a', name: 'Rakesh', role: 'hero', gender: 'male' },
  { id: 'b', name: 'Sita', role: 'side', gender: 'female' },
  { id: 'c', name: 'Dada', role: 'elder', gender: 'male' },
  { id: 'd', name: 'Munni', role: 'child', gender: 'female' },
  { id: 'e', name: 'Bhoot', role: 'ghost', gender: 'female' },
  { id: 'f', name: 'Thakur', role: 'villain', gender: 'male' },
];

test('cast is deterministic per seed and differs between seeds', () => {
  const a = generateUniqueCast('seed-1', ROLES);
  assert.deepEqual(a, generateUniqueCast('seed-1', ROLES));
  assert.notDeepEqual(a, generateUniqueCast('seed-2', ROLES));
});

test('no two characters share hairStyle + outfit + skin', () => {
  for (let s = 0; s < 60; s += 1) {
    const cast = generateUniqueCast(`story-${s}`, ROLES);
    const keys = cast.map((c) => `${c.hairStyle}|${c.outfit}|${c.skin}`);
    assert.equal(new Set(keys).size, keys.length, `seed ${s}`);
  }
});

test('ghost is pale with light outfit', () => {
  const g = generateUniqueCast('x', ROLES).find((c) => c.role === 'ghost')!;
  assert.equal(g.skin, '#D9D6D2');
  assert.ok(['long_loose', 'hooded_saree'].includes(g.hairStyle));
});

test('buildCaptionWords timing is monotonic and covers the range', () => {
  const w = buildCaptionWords('Raat ko "kaun hai wahan?" usne puchha. Bhoot aa gaya.', 2, 10, ['bhoot']);
  assert.ok(w.length > 5);
  assert.equal(w[0]!.start, 2);
  assert.ok(Math.abs(w[w.length - 1]!.end - 10) < 1e-9);
  for (let i = 0; i < w.length; i += 1) {
    assert.ok(w[i]!.end > w[i]!.start);
    if (i) assert.ok(Math.abs(w[i]!.start - w[i - 1]!.end) < 1e-9);
  }
  assert.equal(w.find((x) => x.text === 'kaun')!.tone, 'dialogue');
  assert.equal(w.find((x) => x.text === 'Bhoot')!.tone, 'danger');
  assert.equal(w.find((x) => x.text === 'Raat')!.tone, 'narrator');
  assert.ok(w.every((x) => !/["“”]/.test(x.text)));
});

test('caption grouping: max 5 words and breaks on gaps', () => {
  const words = Array.from({ length: 12 }, (_, i) => ({ text: `w${i}`, start: i * 0.3, end: i * 0.3 + 0.28, tone: 'narrator' as const }));
  assert.ok(groupCaptions(words).every((g) => g.length <= 5));
  const gap = [
    { text: 'a', start: 0, end: 0.3, tone: 'narrator' as const },
    { text: 'b', start: 0.3, end: 0.6, tone: 'narrator' as const },
    { text: 'c', start: 1.5, end: 1.8, tone: 'narrator' as const },
  ];
  const g = groupCaptions(gap);
  assert.equal(g.length, 2);
  assert.equal(g[0]!.length, 2);
});

test('camera clamp never shows outside the stage', () => {
  for (const zoom of [0.3, 0.8, 1, 1.4, 2.5]) {
    for (const x of [-500, 0, 960, 1400, 2800, 4000]) {
      for (const y of [-100, 540, 2000]) {
        const c = clampCamera({ x, y, zoom });
        assert.ok(c.x - 960 / c.zoom >= -1e-6 && c.x + 960 / c.zoom <= 2800 + 1e-6, `x ${x} z ${zoom}`);
        assert.ok(c.y - 540 / c.zoom >= -1e-6 && c.y + 540 / c.zoom <= 1080 + 1e-6, `y ${y} z ${zoom}`);
      }
    }
  }
});

test('lipsync: silence is closed, loud speech opens the mouth', () => {
  const sr = 8000;
  const data = new Float32Array(sr * 2);
  for (let i = sr; i < sr * 2; i += 1) data[i] = Math.sin(i * 0.3) * 0.5;
  const m = mouthFromSamples(data, sr, 30);
  assert.equal(m[5], 0);
  assert.ok(m[50]! > 0.5);
});
