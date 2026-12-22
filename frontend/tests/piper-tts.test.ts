import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePiperVoiceover, PIPER_ENGINE, PIPER_VOICE } from '../src/lib/piper-tts';
import type { Script, VoiceoverPart } from '../src/types';
class TestReader {
  result: string | null = null; error: Error | null = null;
  onload: (() => void) | null = null; onerror: (() => void) | null = null;
  readAsDataURL(blob: Blob) { void blob.arrayBuffer().then(b => { this.result = `data:audio/wav;base64,${Buffer.from(b).toString('base64')}`; this.onload?.(); }); }
}
(globalThis as any).FileReader = TestReader;
const settings = { language: 'en' as const, voice: PIPER_VOICE, rate: 0, volume: 0, pitch: 0 };
const script = { structure: [ {part: 1, audio: 'First.'}, {part: 2, audio: 'Second.'} ] } as Script;
function wav(): Blob { const bytes = new Uint8Array(60); bytes.set(Buffer.from('RIFF'), 0); bytes.set(Buffer.from('WAVE'), 8); return new Blob([bytes]); }
test('saves each part before generating next and resumes without mixing', async () => {
  const events: string[] = []; const saved: VoiceoverPart[] = [];
  await assert.rejects(generatePiperVoiceover(script, settings, { synthesize: async text => { events.push(`synth ${text}`); if (text === 'Second.') throw new Error('stopped'); return wav(); }, onPart: async part => { events.push(`save ${part.part}`); saved.push(part); } }), /stopped/);
  assert.deepEqual(events, ['synth First.', 'save 1', 'synth Second.']);
  assert.equal(saved[0]?.engine, PIPER_ENGINE); assert.match(saved[0]?.audioUrl ?? '', /^data:audio\/wav;base64,/);
  const resumed = await generatePiperVoiceover(script, settings, { resumeParts: saved, synthesize: async text => { assert.equal(text, 'Second.'); return wav(); } });
  assert.equal(resumed.totalParts, 2); assert.equal(resumed.parts[0], saved[0]);
  await assert.rejects(generatePiperVoiceover(script, settings, { resumeParts: [{...saved[0]!, engine: 'google-ai-studio'}], synthesize: async () => wav() }), /boshqa usulda/);
  await assert.rejects(generatePiperVoiceover(script, settings, { synthesize: async () => new Blob(['bad']) }), /WAV/);
});
test('rejects other languages and stops if durable save fails', async () => {
  await assert.rejects(generatePiperVoiceover(script, {...settings, language: 'uz'}, { synthesize: async () => wav() }), /inglizcha/);
  let count = 0;
  await assert.rejects(generatePiperVoiceover(script, settings, { synthesize: async () => { count++; return wav(); }, onPart: () => { throw new Error('storage'); } }), /storage/);
  assert.equal(count, 1);
});
