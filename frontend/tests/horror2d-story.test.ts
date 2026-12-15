import assert from 'node:assert/strict';
import { test } from 'node:test';
import { devanagariToRoman, scriptForVoice } from '../src/lib/horror2d/ai';
import { lintHorrorScript } from '../src/lib/horror2d/script-lint';
import { buildStoryboard, sentenceTimings } from '../src/lib/horror2d/storyboard';
import type { CharacterDNA } from '../src/lib/horror2d/types';

function dna(id: string, role: CharacterDNA['role'], gender: 'male' | 'female' = 'male'): CharacterDNA {
  return { id, name: id[0]!.toUpperCase() + id.slice(1), role, gender, faceShape: 'oval', bodyBuild: 'average', hairStyle: 'short_male', beard: 'none', mustache: 'none', glasses: 'none', outfit: 'kurta', skin: '#c68642', hair: '#111', outfitColor: '#335', accentColor: '#c33', heightScale: 1 };
}
const cast = [dna('rakesh', 'hero'), dna('meera', 'side', 'female'), dna('saaya', 'ghost', 'female')];

const sentences = [
  'Rakesh kitchen mein roti bana raha tha.', 'Phone ki ghanti baji.', 'Number anjaan tha.', 'Usne darwaza band kiya.',
  'Bahar se cheekh sunai di!', 'Meera ne kaha, "Mat jao."', 'Saal pehle yahin ek diya jalta tha.', 'Raat ke baarah baje the.',
  'Kadam seedhi par chal rahe the.', 'Chudail ka saaya deewar par tha.', 'Hawa mein thandi si boo thi.', 'Khidki ke shishe par haath ka nishaan.',
];
function story(parts: boolean): string {
  const block = (n: number) => Array.from({ length: 12 }, (_, i) => sentences[(i + n) % sentences.length]).join('\n');
  return parts ? `---PART 1---\n${block(0)}\n---PART 2---\n${block(3)}\n---PART 3---\n${block(5)}` : block(0) + '\n' + block(2) + '\n' + block(4);
}

function checkContiguous(shots: ReturnType<typeof buildStoryboard>, dur: number) {
  assert.ok(shots.length > 0);
  assert.equal(shots[0]!.start, 0);
  assert.ok(Math.abs(shots[shots.length - 1]!.end - dur) < 1e-9);
  shots.forEach((s, i) => {
    assert.ok(s.end > s.start, `shot ${i} positive length`);
    assert.ok(s.end - s.start <= 4 + 1e-6, `shot ${i} <= 4 s (${s.end - s.start})`);
    if (i > 0) assert.ok(Math.abs(s.start - shots[i - 1]!.end) < 1e-9, `shot ${i} contiguous`);
  });
}

test('storyboard is contiguous, never longer than 4 s and dense enough', () => {
  const dur = 120;
  const shots = buildStoryboard(story(false), dur, cast, { style: 'cutout_ink', seed: 7 });
  checkContiguous(shots, dur);
  assert.ok(shots.length >= 15);
  assert.ok(shots.some(s => s.kind === 'room'));
  assert.ok(shots.some(s => s.kind === 'insert'));
  const rooms = shots.filter(s => s.kind === 'room').length;
  assert.ok(rooms / shots.length > 0.45, `room share ${rooms / shots.length}`);
});

test('PART markers become 3 s chapter cards', () => {
  const dur = 150;
  const shots = buildStoryboard(story(true), dur, cast, { style: 'cutout_ink', seed: 'abc', language: 'hi' });
  checkContiguous(shots, dur);
  const cards = shots.filter(s => s.kind === 'chapter_card');
  assert.equal(cards.length, 2);
  assert.equal(cards[0]!.chapter?.prevLabel, 'PART 1 - KHATAM');
  assert.equal(cards[0]!.chapter?.nextTitle, 'PART 2');
  assert.equal(cards[1]!.chapter?.nextTitle, 'PART 3');
  for (const c of cards) assert.ok(c.end - c.start >= 2.4 && c.end - c.start <= 4);
  const uz = buildStoryboard(story(true), dur, cast, { style: 'cutout_ink', seed: 'abc', language: 'uz' }).find(s => s.kind === 'chapter_card');
  assert.equal(uz?.chapter?.prevLabel, '1-QISM TUGADI');
});

test('same seed gives the same plan, different seed differs', () => {
  const a = buildStoryboard(story(false), 100, cast, { style: 'cutout_ink', seed: 42 });
  const b = buildStoryboard(story(false), 100, cast, { style: 'cutout_ink', seed: 42 });
  const c = buildStoryboard(story(false), 100, cast, { style: 'cutout_ink', seed: 43 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('scare sentences produce a ghost closeup with shake and later a black beat', () => {
  const shots = buildStoryboard(story(false), 120, cast, { style: 'cutout_ink', seed: 1 });
  const scare = shots.find(s => s.kind === 'closeup' && s.vfx?.includes('shake'));
  assert.ok(scare);
  assert.ok(shots.some(s => s.kind === 'black'));
  const gh = shots.find(s => s.kind === 'closeup' && s.closeup?.castId === 'saaya');
  assert.ok(gh?.closeup?.redEyes);
});

test('sentenceTimings cover the duration and scriptForVoice strips markers', () => {
  const t = sentenceTimings(story(true), 90);
  assert.equal(t[0]!.start, 0);
  assert.equal(t[t.length - 1]!.end, 90);
  for (let i = 1; i < t.length; i++) assert.equal(t[i]!.start, t[i - 1]!.end);
  const v = scriptForVoice(story(true));
  assert.ok(!/PART/.test(v));
  assert.ok(v.includes('Phone ki ghanti baji.'));
});

test('lint flags bracket tags, cliches, policy words and long sentences', () => {
  const bad = 'Ek din ki baat hai. [1.5s silence] Wo suicide ke baare mein soch raha tha. ' + 'bahut '.repeat(16) + 'lamba gap.';
  const r = lintHorrorScript(bad, 1, 'hi');
  const msgs = r.issues.map(i => i.message).join('\n');
  assert.ok(r.issues.some(i => i.level === 'error' && /Qavs/.test(i.message)));
  assert.ok(/klishe/.test(msgs));
  assert.ok(/siyosat/.test(msgs));
  assert.ok(r.issues.some(i => i.level === 'warn' && /14 so/.test(i.message)));
  assert.ok(r.issues.some(i => i.level === 'warn' && /Davomiylik/.test(i.message)));
  const clean = lintHorrorScript('Rasoi mein chai ubal rahi thi.\nPhone ghanti bajne laga.', 0.02, 'hi');
  assert.equal(clean.issues.filter(i => i.level === 'error').length, 0);
});

test('devanagariToRoman gives readable Hinglish', () => {
  assert.match(devanagariToRoman('भूत'), /^bh(oo|u)t$/);
  assert.equal(devanagariToRoman('है'), 'hai');
  assert.equal(devanagariToRoman('कमरा'), 'kamraa');
  assert.equal(devanagariToRoman('रसोई में फोन बजा।'), 'rasoee men fon bajaa.');
});
