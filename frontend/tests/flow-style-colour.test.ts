import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultFlowStyleForNiche, isDefaultFlowStyle, upgradeLegacyFlowStyle } from '../src/lib/flow-extension';

const OLD_SEPIA = 'Epic history documentary visuals: realistic painted scenes of the exact people, places and events named in each numbered line, era-accurate uniforms, flags, architecture and faces, sepia archival-photo look, dramatic cinematic lighting, 16:9 landscape, no text, no letters, no watermark, no graphic gore. Show a map only when the line itself mentions a map.';
const OLD_VAULT = 'Documentary 2D illustration, muted sepia and slate-blue palette, soft ink outlines, painterly texture, realistic proportions, calm expressions, historically plausible settings, 16:9, no text, no letters, no watermark, nothing graphic.';

test('documentary styles ask Flow for full-colour images, never sepia', () => {
  for (const niche of ['entire_history', 'vault_verse']) {
    const style = defaultFlowStyleForNiche(niche);
    assert.match(style, /full colou?r/i);
    assert.doesNotMatch(style.replace(/never sepia/gi, ''), /sepia/i);
  }
});

test('old untouched sepia defaults are upgraded; custom styles are kept', () => {
  assert.equal(upgradeLegacyFlowStyle(OLD_SEPIA), defaultFlowStyleForNiche('entire_history'));
  assert.match(upgradeLegacyFlowStyle(OLD_VAULT), /Documentary 2D illustration/); // old works keep their earlier style
  assert.match(defaultFlowStyleForNiche('vault_verse'), /stick-figure/);
  assert.equal(upgradeLegacyFlowStyle('my own sepia style'), 'my own sepia style');
  assert.ok(isDefaultFlowStyle(OLD_SEPIA));
});

test('entire_history asks Flow for the cartoon history-channel look; old realistic default upgrades', () => {
  const style = defaultFlowStyleForNiche('entire_history');
  assert.match(style, /2D cartoon/);
  assert.match(style, /map/);
  assert.match(style, /never photorealistic/);
  const oldRealistic = 'Epic history documentary visuals in FULL COLOUR: realistic painted scenes of the exact people, places and events named in each numbered line, era-accurate uniforms, flags, architecture and faces, rich saturated natural colours (crimson, gold, deep blue, warm skin tones, green landscapes), dramatic cinematic lighting with strong contrast, one clear subject per image, 16:9 landscape, never black-and-white, never sepia, never grey or washed out, no text, no letters, no watermark, no graphic gore. Show a map only when the line itself mentions a map.';
  assert.equal(upgradeLegacyFlowStyle(oldRealistic), style);
  assert.ok(isDefaultFlowStyle(oldRealistic));
});
