import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_ALIEN_SETTINGS, buildFlowItems, buildScenes, danceMotion, estimateBpm, isUnisonBeat, poseIndexAt, sceneAt,
} from '../src/lib/alien-dance/plan';
import { alphaBounds, cutoutLooksValid, removeFlatBackground, stickerOutline } from '../src/lib/alien-dance/cutout';
import { MUSIC_RATE, onsetEnvelope, synthDanceLoop, wavBytes } from '../src/lib/alien-dance/music';

test('Flow gets one picture per alien pose plus the backgrounds, in order', () => {
  const s = { ...DEFAULT_ALIEN_SETTINGS, cast: ['red', 'green'], posesPerAlien: 4, sceneCount: 3 };
  const items = buildFlowItems(s);
  assert.equal(items.length, 2 * 4 + 3);
  assert.equal(items[0]!.id, 'alien-red-hands-up');
  assert.match(items[0]!.prompt, /white background/i);
  assert.match(items[0]!.prompt, /red/);
  assert.equal(items.at(-1)!.kind, 'background');
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
});

test('backgrounds change every sceneSec and every alien gets screen time', () => {
  const s = { ...DEFAULT_ALIEN_SETTINGS, durationSec: 180, sceneSec: 30, onScreen: 5 };
  const scenes = buildScenes(s, 6);
  assert.equal(scenes.length, 6);
  assert.equal(scenes[1]!.start, 30);
  assert.equal(new Set(scenes.map((x) => x.background)).size, 6);
  const seen = new Set(scenes.flatMap((x) => x.crew));
  assert.equal(seen.size, s.cast.length);
  assert.ok(scenes.every((x) => x.crew.length === 5));
  assert.equal(sceneAt(scenes, 45)!.start, 30);
  assert.equal(sceneAt(scenes, 999)!.start, 150);
});

test('poses change on the beat, aliens are not clones, unison moments exist', () => {
  let changes = 0;
  for (let b = 1; b < 64; b++) if (poseIndexAt('red', b, 8, 7) !== poseIndexAt('red', b - 1, 8, 7)) changes++;
  assert.ok(changes > 20, `only ${changes} pose changes`);
  let same = 0;
  for (let b = 0; b < 64; b++) if (!isUnisonBeat(b) && poseIndexAt('red', b, 8, 7) === poseIndexAt('blue', b, 8, 7)) same++;
  assert.ok(same < 20, `red and blue match on ${same} beats`);
  const unison = [32, 33].map((b) => new Set(['red', 'blue', 'green'].map((a) => poseIndexAt(a, b, 8, 7))).size);
  assert.deepEqual(unison, [1, 1]);
  for (let b = 0; b < 100; b++) { const p = poseIndexAt('green', b, 5, 3); assert.ok(p >= 0 && p < 5); }
});

test('dance motion hops and squashes within sane limits', () => {
  for (let t = 0; t < 4; t += 0.05) {
    const m = danceMotion('pink', 2, t, 120, 8, 7);
    assert.ok(m.y <= 0 && m.y >= -0.04);
    assert.ok(m.scaleY <= 1 && m.scaleY > 0.9);
    assert.ok(Math.abs(m.rotate) <= 4.01);
  }
});

function canvas(w: number, h: number): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4).fill(255);
  // red disc in the middle with white "eyes" inside (must stay opaque)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if ((x - 50) ** 2 + (y - 50) ** 2 < 30 ** 2) { d[i] = 230; d[i + 1] = 40; d[i + 2] = 40; }
    if ((x - 45) ** 2 + (y - 45) ** 2 < 5 ** 2) { d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; }
  }
  return d;
}

test('white background is removed but white inside the character stays', () => {
  const img = { data: canvas(100, 100), width: 100, height: 100 };
  const cut = removeFlatBackground(img);
  assert.ok(cutoutLooksValid(cut));
  assert.equal(cut.data[3], 0); // corner transparent
  assert.equal(cut.data[(45 * 100 + 45) * 4 + 3], 255); // eye still opaque
  const box = alphaBounds(cut)!;
  assert.ok(box.w >= 58 && box.w <= 62);
  const st = stickerOutline(cut, 5);
  assert.ok(st.width >= box.w + 10);
  // a pixel 3 px outside the disc edge is white outline
  const cx = Math.floor(st.width / 2), y = Math.floor(st.height / 2);
  const ox = cx + 30 + 2;
  const i = (y * st.width + ox) * 4;
  assert.ok(st.data[i + 3]! > 200 && st.data[i]! > 240 && st.data[i + 1]! > 240);
});

test('a full scene (no flat background) is rejected', () => {
  const w = 60, h = 40, d = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) { d[p * 4] = (p * 37) % 255; d[p * 4 + 1] = (p * 91) % 255; d[p * 4 + 2] = (p * 13) % 255; d[p * 4 + 3] = 255; }
  assert.equal(cutoutLooksValid(removeFlatBackground({ data: d, width: w, height: h })), false);
});

test('built-in music is a valid WAV and its tempo can be detected', () => {
  const pcm = synthDanceLoop(20, 120);
  assert.equal(pcm.length, 20 * MUSIC_RATE);
  const wav = wavBytes(pcm);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
  assert.equal(wav.length, 44 + pcm.length * 2);
  const { env, envRate } = onsetEnvelope(pcm, MUSIC_RATE);
  const bpm = estimateBpm(env, envRate);
  assert.ok(Math.abs(bpm - 120) <= 3, `bpm ${bpm}`);
});

test('first beat of an uploaded track is found, so hops land on the drums', async () => {
  const { estimateBeatOffset } = await import('../src/lib/alien-dance/plan');
  const pcm = synthDanceLoop(20, 126);
  const shifted = new Float32Array(pcm.length);
  const lead = Math.round(0.2 * MUSIC_RATE);
  shifted.set(pcm.subarray(0, pcm.length - lead), lead);
  const { env, envRate } = onsetEnvelope(shifted, MUSIC_RATE);
  const bpm = estimateBpm(env, envRate);
  assert.ok(Math.abs(bpm - 126) <= 3, `bpm ${bpm}`);
  const off = estimateBeatOffset(env, envRate, bpm);
  assert.ok(Math.abs(off - 0.2) < 0.04, `offset ${off}`);
  const { fitBeatGrid } = await import('../src/lib/alien-dance/plan');
  // a rough estimate 1 BPM off is corrected, so 60 s later the hops are still on the beat
  const grid = fitBeatGrid(env, envRate, 125);
  assert.ok(Math.abs(grid.bpm - 126) < 0.2, `fitted ${grid.bpm}`);
  assert.ok(Math.abs(grid.offset - 0.2) < 0.04, `fitted offset ${grid.offset}`);
});
