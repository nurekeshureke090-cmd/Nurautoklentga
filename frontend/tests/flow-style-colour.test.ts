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

test('entire_history asks Flow for realistic documentary visuals and maps; old cartoon default upgrades', () => {
  const style = defaultFlowStyleForNiche('entire_history');
  assert.match(style, /Realistic history documentary/);
  assert.match(style, /map/);
  assert.match(style, /never 2D cartoon/);
  const oldCartoon = 'Hand-drawn 2D cartoon illustration for an educational history YouTube channel, in full colour: bold clean black outlines, flat vibrant colours, soft cel shading, simple expressive cartoon characters with big eyes and exaggerated emotions in era-accurate clothes, detailed colourful background of the exact place and event in each numbered line. When a line names countries, regions, cities, borders, a journey or a war front, draw a colourful cartoon map of that area instead: bright flat country colours, small cartoon buildings, ships, soldiers or icons, bold arrows for movement. 16:9 landscape, never photorealistic, never sepia, never grey, no text, no letters, no labels, no captions, no watermark, no gore.';
  assert.equal(upgradeLegacyFlowStyle(oldCartoon), style);
  assert.ok(isDefaultFlowStyle(oldCartoon));
});
