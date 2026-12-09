import test from 'node:test';
import assert from 'node:assert/strict';
import { fallbackBeatPrompt, splitNarrationIntoBeats } from '../src/modules/image/shot-beats.js';
import { ImageService } from '../src/modules/image/image.service.js';

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

test('beats keep every word in order and match the requested count', () => {
  const narration = 'In 1896 Britain gave Sultan Khalid an ultimatum. He refused to leave the palace. ' +
    'At nine o\'clock five warships opened fire on Zanzibar. Thirty-eight minutes later the war was over.';
  for (const n of [1, 2, 3, 4, 7]) {
    const beats = splitNarrationIntoBeats(narration, n);
    assert.equal(beats.length, n);
    assert.equal(clean(beats.join(' ')), clean(narration));
    assert.ok(beats.every((b) => b.trim().length > 0));
  }
});

test('beats prefer sentence boundaries', () => {
  const beats = splitNarrationIntoBeats('One two three four five. Six seven eight nine ten.', 2);
  assert.deepEqual(beats, ['One two three four five.', 'Six seven eight nine ten.']);
});

test('short narration yields one beat per word, empty yields none', () => {
  assert.deepEqual(splitNarrationIntoBeats('Ikki so‘z', 5), ['Ikki', 'so‘z']);
  assert.deepEqual(splitNarrationIntoBeats('   ', 3), []);
});

test('fallback prompt leads with the spoken beat and the title', () => {
  const prompt = fallbackBeatPrompt({ title: 'Anglo-Zanzibar War', beat: 'Five warships opened fire.', visual: 'Cinematic 4K, YouTube thumbnail quality, harbor' });
  assert.match(prompt, /^Illustrate this moment: "Five warships opened fire\."/);
  assert.doesNotMatch(fallbackBeatPrompt({ title: 'T', beat: 'b', visual: 'Illustration inspired by this narration: other moment' }), /other moment/);
  assert.match(prompt, /Anglo-Zanzibar War/);
  assert.doesNotMatch(prompt, /Cinematic 4K/);
});

test('generatePrompts ties each prompt to its narration beat', async () => {
  const prev = process.env.AI_SHOT_PROMPTS;
  process.env.AI_SHOT_PROMPTS = 'false';
  try {
    const service = new ImageService({} as never);
    const script = {
      title: 'The Shortest War', hook: '',
      structure: [
        { part: 1, timecode: '', type: 'intro', content: 'x', visual: 'harbor', audio: 'First sentence here. Second sentence here.', tone: '', durationSeconds: 12 },
        { part: 2, timecode: '', type: 'story_1', content: 'x', visual: 'palace', audio: 'Only one line.', tone: '', durationSeconds: 4 },
      ],
    };
    const { prompts, plan } = await service.generatePrompts({ script, research: {}, analysis: {}, secondsPerShot: 6 } as never);
    assert.deepEqual(plan, [{ partNumber: 1, shotCount: 2 }, { partNumber: 2, shotCount: 2 }]);
    const part1 = prompts.filter((p) => p.partNumber === 1);
    assert.deepEqual(part1.map((p) => p.beatText), ['First sentence here.', 'Second sentence here.']);
    assert.ok(part1[0]!.prompt.includes('First sentence here.'));
    assert.ok(part1[1]!.prompt.includes('Second sentence here.'));
    for (const part of script.structure) {
      const joined = prompts.filter((p) => p.partNumber === part.part).map((p) => p.beatText).join(' ');
      assert.equal(clean(joined), clean(part.audio));
    }
  } finally {
    if (prev === undefined) delete process.env.AI_SHOT_PROMPTS; else process.env.AI_SHOT_PROMPTS = prev;
  }
});
