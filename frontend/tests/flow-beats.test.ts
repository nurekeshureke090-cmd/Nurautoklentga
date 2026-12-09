import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScenesTextFromScript } from '../src/lib/flow-template-preset';
import { flowHeaderForTitle, upgradeLegacyFlowStyle, defaultFlowStyleForNiche } from '../src/lib/flow-extension';
import { buildScenes } from '../src/lib/projects';
import type { Script } from '../src/types';

const script: Script = {
  title: 'Anglo-Zanzibar War', hook: '',
  metadata: { totalDuration: '', wordCount: 0, estimatedWordsPerMinute: 150, tone: '', difficulty: 'Easy', productionTips: [] },
  structure: [{ part: 1, timecode: '', type: 'intro', content: 'x', visual: 'harbor', audio: 'Sultan Khalid seized the palace. Five British warships opened fire.', tone: '', durationSeconds: 12 }],
};

test('script scene list gives each image its own narration beat, in order', () => {
  const lines = buildScenesTextFromScript(script, 2).split('\n\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0]!, /^#01 .*Sultan Khalid seized the palace\./);
  assert.match(lines[1]!, /^#02 .*Five British warships opened fire\./);
  assert.ok(lines.every((l) => l.includes('Anglo-Zanzibar War')));
});

test('flow header names the title; legacy map-heavy style is upgraded', () => {
  assert.match(flowHeaderForTitle('Anglo-Zanzibar War'), /Anglo-Zanzibar War/);
  const legacy = 'Epic history documentary visuals: realistic painted battle and court scenes, sepia archival-photo look, vintage campaign maps with arrows and borders, era-accurate uniforms, flags, architecture and leaders, dramatic cinematic lighting, 16:9 landscape, no text, no letters, no watermark, no graphic gore.';
  assert.equal(upgradeLegacyFlowStyle(legacy), defaultFlowStyleForNiche('entire_history'));
  assert.doesNotMatch(defaultFlowStyleForNiche('entire_history'), /campaign maps with arrows/);
  assert.equal(upgradeLegacyFlowStyle('my own style'), 'my own style');
});

test('scene plan frames follow the scene voice text instead of repeating one description', () => {
  const [scene] = buildScenes('Sultan Khalid seized the palace and refused to leave. Five British warships opened fire on the harbor at nine.', [], 'Anglo-Zanzibar War');
  assert.ok(scene!.frames.length >= 1);
  const joined = scene!.frames.map((f) => f.prompt).join(' ');
  assert.match(joined, /Sultan Khalid/);
  assert.doesNotMatch(joined, /central asian look/);
});
