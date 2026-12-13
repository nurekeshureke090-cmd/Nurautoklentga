import test from 'node:test';
import assert from 'node:assert/strict';
import { concatWav, geminiVoiceName, isWav, pcmOf, splitForGemini, wavDurationSec, wavFormat, wavFromPcm } from '../src/lib/gemini-tts';
import { looksLikeTalking, parseCommentary, wordsToSegments } from '../src/lib/roblox/ai';

const pcm = (samples: number) => new Uint8Array(samples * 2).fill(1);

test('WAV helpers: header, PCM extraction, merge and duration', () => {
  const a = wavFromPcm(pcm(24000));
  assert.ok(isWav(a));
  assert.equal(pcmOf(a).length, 48000);
  assert.equal(wavDurationSec(a), 1);
  const merged = concatWav([a, pcm(12000)]);
  assert.equal(wavDurationSec(merged), 1.5);
});

test('voice mapping keeps gemini voices and maps edge voices by gender', () => {
  assert.equal(geminiVoiceName('gemini-Puck'), 'Puck');
  assert.equal(geminiVoiceName('en-US-AriaNeural'), 'Sulafat');
  assert.equal(geminiVoiceName('en-US-GuyNeural'), 'Charon');
  assert.equal(geminiVoiceName('uz-UZ-SardorNeural'), 'Charon');
});

test('long text is split on sentences under the limit', () => {
  const text = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(' ');
  const parts = splitForGemini(text, 200);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.length <= 200));
  assert.equal(parts.join(' '), text);
});

test('WAV format is read from the header (AI Studio may return other rates)', () => {
  const w = wavFromPcm(pcm(44100), 44100);
  assert.equal(wavFormat(w).sampleRate, 44100);
  assert.equal(wavDurationSec(w), 1);
  assert.equal(wavDurationSec(concatWav([w, w])), 2);
});

test('Whisper hallucination over game music is not treated as the player talking', () => {
  const words = (s: string) => s.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.3 }));
  assert.equal(looksLikeTalking(words('Thank you. Thank you. Thank you. Thank you. Thank you.'), 60), false);
  assert.equal(looksLikeTalking(words('okay guys today we are going to beat the hardest obby in roblox let us go watch this jump no way'), 60), true);
  const segs = wordsToSegments(words('one two three four five six'));
  assert.deepEqual(segs.map((s) => s.text), ['one two three four', 'five six']);
});

test('commentary JSON is validated and clipped to the recording', () => {
  const r = parseCommentary({ lines: [{ t: 1, text: ' okay watch this ' }, { t: 500, text: 'too late' }, { t: 3, text: '' }], highlights: [{ t: 10, label: 'NO WAY!', kind: 'epic' }, { t: 12, label: '' }, { t: 13, label: 'oops', kind: 'weird' }] }, 60, false);
  assert.deepEqual(r.lines, [{ t: 1, text: 'okay watch this' }]);
  assert.deepEqual(r.highlights, [{ t: 10, label: 'NO WAY!', kind: 'epic' }, { t: 13, label: 'oops' }]);
  assert.equal(parseCommentary({ lines: [{ t: 1, text: 'x' }] }, 60, true).lines.length, 0);
});
