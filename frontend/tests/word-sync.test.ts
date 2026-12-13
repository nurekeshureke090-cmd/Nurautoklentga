import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alignTokens, beatStartsFromWords, normalizeWord, tokenize, type WordTime } from '../src/lib/word-sync';
import { introClipCount, introEndSec, placeIntroClips, veoIntroPrompts } from '../src/lib/veo-intro';

const words = (text: string, start = 0, step = 0.4): WordTime[] =>
  text.split(' ').map((w, i) => ({ text: ` ${w}`, start: start + i * step, end: start + i * step + 0.3 }));

test('normalises punctuation and case so script and Whisper words match', () => {
  assert.equal(normalizeWord('BC,'), 'bc');
  assert.equal(normalizeWord('Ugarit’s'), 'ugarits');
  assert.deepEqual(tokenize('Then — the earth shook.'), ['then', 'the', 'earth', 'shook']);
});

test('each beat starts on the time its first word was heard', () => {
  const beats = ['Cities burned.', 'Kings vanished.', 'Writing itself was forgotten.'];
  const heard = words('cities burned kings vanished writing itself was forgotten');
  assert.deepEqual(beatStartsFromWords(beats, heard, 4), [0, 0.8, 1.6]);
});

test('misheard and missing words are tolerated by alignment and interpolation', () => {
  const beats = ['The Hittite king begs for grain.', 'Egypt sent grain north.'];
  // Whisper heard "hit tight" and dropped "for".
  const heard = words('the hit tight king begs grain egypt sent grain north');
  const starts = beatStartsFromWords(beats, heard, 5)!;
  assert.equal(starts[0], 0);
  assert.ok(Math.abs(starts[1]! - 2.4) < 1e-9);
  assert.equal(alignTokens(['a', 'b'], words('x y'))[0], null);
});

test('falls back (null) when recognition does not match the script', () => {
  assert.equal(beatStartsFromWords(['Hello world.', 'Second beat here.'], words('completely different audio content'), 3), null);
  assert.equal(beatStartsFromWords(['a'], [], 3), null);
});

const frames = Array.from({ length: 12 }, (_, i) => ({ num: i + 1, startSec: i * 6.5, durationSec: 6.5, voiceText: `beat ${i + 1}`, prompt: `#${i + 1} shot ${i + 1}`, src: `img${i + 1}` }));

test('Veo intro covers only ~40 s, ends on a shot boundary, 8 s per clip', () => {
  assert.equal(introEndSec(frames), 39);
  assert.equal(introClipCount(39), 5);
  const prompts = veoIntroPrompts(frames, 'Bronze Age');
  assert.equal(prompts.length, 5);
  assert.match(prompts[0]!, /Scene: shot 1/);
  assert.match(prompts[0]!, /beat 1/);
});

test('intro clips replace only the intro shots and stretch to their slot', () => {
  const clips = Array.from({ length: 5 }, (_, i) => ({ src: `data:video/mp4;base64,${i}`, durationSec: 8 }));
  const out = placeIntroClips(frames, clips);
  assert.equal(out.length, 5 + 6);
  assert.equal(out[0]!.src, 'data:video/mp4;base64,0');
  assert.ok(Math.abs((out[0] as { playbackRate: number }).playbackRate - 8 / 7.8) < 1e-9);
  assert.equal(out[5]!.num, 7);
  assert.equal(out[5]!.startSec, 39);
  assert.deepEqual(placeIntroClips(frames, []), frames);
});
