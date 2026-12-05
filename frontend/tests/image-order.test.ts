import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlowResults } from '../src/lib/flow-media-results';
import { imageOrderSlots, swapImageOrder } from '../src/lib/image-order';
import { buildSynchronizedTimeline, scriptSignature } from '../src/lib/synchronized-timeline';
import type { Script, VoiceoverResponse } from '../src/types';

test('100 Flow images stay in prompt and narration order after correcting a reversed first and last frame', async () => {
  const script: Script = { title: '100 frames', hook: '', metadata: { totalDuration: '', wordCount: 0, estimatedWordsPerMinute: 0, tone: '', difficulty: 'Easy', productionTips: [] }, structure: Array.from({ length: 10 }, (_, i) => ({ part: i + 1, type: 'story_1', timecode: '', content: `narration ${i + 1}`, audio: `narration ${i + 1}`, visual: `visual ${i + 1}`, tone: '' })) };
  const items = Array.from({ length: 100 }, (_, i) => ({ id: `${Math.floor(i / 10) + 1}-${i % 10}`, prompt: `#${i + 1} expected picture ${i + 1}`, mode: 'image' as const }));
  const data = new Map(items.slice().reverse().map((item, reverseIndex) => {
    const i = 99 - reverseIndex;
    const actual = i === 0 ? 100 : i === 99 ? 1 : i + 1;
    return [item.id, { id: item.id, base64: `data:image/png;base64,${actual}`, mimeType: 'image/png', isVideo: false }];
  }));
  const result = { ...buildFlowResults(items, data, script), sourceKind: 'script' as const, scriptSignature: scriptSignature(script), complete: true };
  assert.equal(result.orderVerified, false);
  const before = imageOrderSlots(result, script)!;
  assert.equal(before[0]!.src, 'data:image/png;base64,100');
  assert.equal(before[99]!.src, 'data:image/png;base64,1');
  const swapped = swapImageOrder(result, script, 0, 99);
  const slots = imageOrderSlots(swapped, script)!;
  assert.equal(slots[0]!.src, 'data:image/png;base64,1');
  assert.equal(slots[99]!.src, 'data:image/png;base64,100');
  assert.equal(slots[0]!.prompt, '#1 expected picture 1');
  assert.equal(slots[99]!.prompt, '#100 expected picture 100');
  const voiceover: VoiceoverResponse = { parts: script.structure.map((p) => ({ part: p.part, text: p.audio, audioUrl: `a${p.part}`, audioPath: '', voice: '', language: 'en', format: 'mp3', size: 1 })), totalParts: 10, totalSize: 10, language: 'en', generatedAt: '' };
  const args = [script, voiceover, swapped, async () => 40, (s: string) => s, (s: string) => s] as const;
  await assert.rejects(() => buildSynchronizedTimeline(...args), /tartibi tasdiqlanmagan/);
  const timeline = await buildSynchronizedTimeline(script, voiceover, { ...swapped, orderVerified: true }, async () => 40, (s) => s, (s) => s);
  assert.equal(timeline.frames.length, 100);
  timeline.frames.forEach((frame, i) => { assert.equal(frame.src, `data:image/png;base64,${i + 1}`); assert.equal(frame.startSec, i * 4); assert.equal(frame.durationSec, 4); assert.equal(frame.sceneNum, Math.floor(i / 10) + 1); });
});

test('scene swap updates both prompt slots and scene montage without moving prompt labels', () => {
  const items = Array.from({ length: 8 }, (_, i) => ({ id: `${Math.floor(i / 6) + 1}-${i % 6}`, prompt: `#${i + 1}`, mode: 'image' as const }));
  const media = new Map(items.map((item, i) => [item.id, { id: item.id, base64: `data:image/png;base64,${i}`, mimeType: 'image/png', isVideo: false }]));
  const image = { ...buildFlowResults(items, media, null, 'project', 'plan'), complete: true };
  const swapped = swapImageOrder(image, null, 0, 7);
  assert.equal(swapped.sceneFrames?.[0], 'data:image/png;base64,7');
  assert.equal(swapped.sceneFrames?.[7], 'data:image/png;base64,0');
  assert.equal(imageOrderSlots(swapped, null)?.[0]?.prompt, '#1');
  assert.equal(imageOrderSlots(swapped, null)?.[0]?.src, swapped.sceneFrames?.[0]);
  assert.equal(swapped.orderVerified, false);
  assert.throws(() => swapImageOrder(swapped, null, -1, 3));
  assert.equal(imageOrderSlots({ ...swapped, complete: false }, null), null);
});

test('script review uses playback order even when numbered parts are not sorted', () => {
  const make = (part: number) => ({ part, type: 'story', timecode: '', content: `${part}`, audio: `${part}`, visual: `${part}`, tone: '' });
  const script: Script = { title: 'test', hook: '', metadata: { totalDuration: '', wordCount: 0, estimatedWordsPerMinute: 0, tone: '', difficulty: 'Easy', productionTips: [] }, structure: [make(7), make(2)] };
  const image = { sourceKind: 'script' as const, totalImages: 2, orderSlots: [{ part: 2, shot: 0 }, { part: 7, shot: 0 }], images: [{ ...make(2), imagePrompt: 'two', shots: ['two'] }, { ...make(7), imagePrompt: 'seven', shots: ['seven'] }] };
  assert.deepEqual(imageOrderSlots(image, script)?.map((slot) => slot.src), ['seven', 'two']);
  assert.deepEqual(imageOrderSlots(swapImageOrder(image, script, 0, 1), script)?.map((slot) => slot.src), ['two', 'seven']);
});
