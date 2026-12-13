import test from 'node:test';
import assert from 'node:assert/strict';
import { SIGNAL_STEP, buildEditPlan, captionChunks, groupCommentary, keptRanges, placeCommentary, srcToOut } from '../src/lib/roblox/edit-plan';
import { researchNicheId } from '../src/lib/research-niche';
import { NICHES } from '../src/server/youtube-marketing/server.mjs';
import { isRelevantVideo } from '../src/server/youtube-marketing/relevance.mjs';

/** 60 s recording: action everywhere except a still, silent 20-35 s stretch, one loud peak at 50 s. */
function signals() {
  const n = 60 / SIGNAL_STEP;
  const energy = Array.from({ length: n }, (_, i) => (i * SIGNAL_STEP >= 20 && i * SIGNAL_STEP < 35 ? 0.01 : 0.3 + 0.05 * Math.sin(i)));
  const motion = Array.from({ length: n }, (_, i) => (i * SIGNAL_STEP >= 20 && i * SIGNAL_STEP < 35 ? 0.001 : 0.2));
  energy[100] = 2; // 50 s explosion
  return { durationSec: 60, energy, motion };
}

test('dead still + silent stretch is cut, the rest is kept in order', () => {
  const ranges = keptRanges(signals());
  assert.equal(ranges.length, 2);
  assert.ok(Math.abs(ranges[0]![1] - 20.35) < 0.01);
  assert.ok(Math.abs(ranges[1]![0] - 34.65) < 0.01);
  const plan = buildEditPlan(signals());
  assert.ok(plan.removedSec > 14 && plan.removedSec < 15);
  assert.equal(plan.clips[1]!.outStart, plan.clips[0]!.srcEnd - plan.clips[0]!.srcStart);
  assert.equal(srcToOut(plan.clips, 25), null);
});

test('player talking inside a quiet stretch is never cut', () => {
  const s = { ...signals(), speech: [{ start: 26, end: 29, text: 'okay where do I go now' }] };
  const ranges = keptRanges(s);
  assert.ok(ranges.some(([a, b]) => a <= 26 && b >= 29));
  const plan = buildEditPlan(s);
  assert.ok(plan.captions.length >= 2);
  assert.ok(plan.captions.every((c) => c.text.split(' ').length <= 4));
});

test('loud peak gets a punch-in zoom, shake and pop-up; AI highlight adds its label', () => {
  const plan = buildEditPlan({ ...signals(), highlights: [{ t: 10, label: 'so close', kind: 'fail' }] });
  const peakOut = srcToOut(plan.clips, 50)!;
  assert.ok(plan.zooms.some((z) => Math.abs(z.outTime - peakOut) < 0.6));
  assert.ok(plan.shakes.some((z) => Math.abs(z.outTime - peakOut) < 0.6));
  assert.ok(plan.popups.some((p) => p.text === 'SO CLOSE' && Math.abs(p.outTime - 10.1) < 0.01));
  assert.ok(plan.shakes.some((z) => z.outTime === 10));
});

test('never cuts below the minimum keep ratio', () => {
  const n = 100 / SIGNAL_STEP;
  const quiet = { durationSec: 100, energy: Array.from({ length: n }, (_, i) => (i < 10 ? 1 : 0)), motion: Array.from({ length: n }, (_, i) => (i < 10 ? 1 : 0)) };
  const plan = buildEditPlan(quiet, { minKeepRatio: 0.5 });
  assert.ok(plan.totalSec >= 50 - 1e-6, `kept ${plan.totalSec}`);
});

test('commentary blocks do not overlap and move past cut moments', () => {
  const plan = buildEditPlan(signals());
  const placed = placeCommentary(plan.clips, plan.totalSec, [
    { t: 1, durSec: 4, text: 'a' }, { t: 2, durSec: 2, text: 'b' }, { t: 25, durSec: 2, text: 'cut moment' },
  ]);
  assert.equal(placed.length, 3);
  assert.ok(placed[1]!.outStart >= placed[0]!.outStart + placed[0]!.durSec);
  assert.ok(Math.abs(placed[2]!.outStart - plan.clips[1]!.outStart) < 1e-9);
});

test('close commentary lines are grouped into one TTS request', () => {
  const groups = groupCommentary([{ t: 0, text: 'okay okay' }, { t: 2, text: 'watch this' }, { t: 30, text: 'no way!' }]);
  assert.deepEqual(groups, [{ t: 0, text: 'okay okay watch this' }, { t: 30, text: 'no way!' }]);
  assert.equal(captionChunks([{ start: 0, end: 4, text: 'one two three four five six seven eight' }]).length, 2);
});

test('roblox niche is registered and filters scam titles', () => {
  assert.equal(researchNicheId('Roblox Gaming'), 'roblox');
  const config = NICHES.roblox;
  assert.ok(config);
  assert.equal(isRelevantVideo({ title: 'Roblox but every second you get faster', description: '' }, config), true);
  assert.equal(isRelevantVideo({ title: 'FREE ROBUX generator 2026 roblox', description: '' }, config), false);
  assert.equal(isRelevantVideo({ title: 'Minecraft hardcore 100 days', description: '' }, config), false);
});

test('highlights get matching overlay + meme sound; cuts get a whoosh', async () => {
  const plan = buildEditPlan({ ...signals(), highlights: [{ t: 5, label: 'boom', kind: 'epic' }, { t: 12, label: 'oops', kind: 'fail' }, { t: 14, label: 'too close', kind: 'win' }] });
  assert.deepEqual(plan.effects.map((e) => e.kind).slice(0, 2), ['explosion', 'fail']);
  assert.ok(!plan.effects.some((e) => e.kind === 'victory'), 'effects keep a 5 s gap');
  assert.ok(plan.sfx.some((c) => c.name === 'boom' && c.outTime === 5));
  assert.ok(plan.sfx.some((c) => c.name === 'sadTrombone'));
  assert.ok(plan.sfx.some((c) => c.name === 'whoosh'), 'jump cut whoosh');
  const { synth, toWav, SFX_RATE } = await import('../src/lib/roblox/sfx');
  for (const name of ['boom', 'whoosh', 'airhorn', 'sadTrombone', 'heartbeat', 'victory', 'scratch'] as const) {
    const pcm = synth(name);
    assert.ok(pcm.length > SFX_RATE * 0.3, name);
    assert.ok(pcm.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.0001), name);
    assert.ok(Math.max(...pcm.map(Math.abs)) > 0.1, `${name} is audible`);
    assert.equal(toWav(pcm).length, 44 + pcm.length * 2);
  }
});
