import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
import { renderToString } from 'react-dom/server';

// The Remotion media package is ESM/browser-only. Bundle UI with minimal player
// stubs for a Node server-render test; real playback/export needs a browser.
const bundle = await build({
  stdin: { contents: "export {default as StudioEffects} from './src/components/studio/StudioEffects'; export {buildCompositionProps} from './src/components/montage/RemotionPreview'; export {default as StickFigure} from './src/components/studio/StickFigure';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', jsx: 'automatic', write: false,
  plugins: [{ name: 'stub-remotion-browser-media', setup(b) {
    b.onResolve({ filter: /^(?:remotion|@remotion\/(?:player|media))$/ }, args => ({ path: args.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: "export const Player = () => null; export const Audio = () => null; export const Video = () => null; export const AbsoluteFill = () => null; export const Img = () => null; export const Sequence = () => null; export const interpolate = () => 1; export const spring = () => 1; export const useCurrentFrame = () => globalThis.TEST_REMOTION_FRAME || 0; export const useVideoConfig = () => ({fps:30,durationInFrames:105});", loader: 'js' }));
  } }],
});
const mod = { exports: {} as any };
new Function('module', 'exports', 'require', bundle.outputFiles[0]!.text)(mod, mod.exports, createRequire(import.meta.url));
const { StudioEffects, StickFigure, buildCompositionProps } = mod.exports;

test('studio explains automatic audio without manual effects or gesture controls', () => {
  const html = renderToString(React.createElement(StudioEffects, {
    slots: [{ part: 1, shot: 0, src: 'data:image/png;base64,YQ==', prompt: 'scene' }],
    clips: [], savedCueCount: 3, disabled: false, onClip: async () => {},
  }));
  assert.match(html, /Ovoz effektlari avtomatik qo‘shiladi/);
  assert.match(html.replace(/<!-- -->/g, ""), /Avvalgi 3 ta effekt/);
  assert.match(html, /<details/);
  assert.match(html, /Tayyor harakatli videoni/);
  assert.doesNotMatch(html, /Qo‘l ishorasi|Qadah ko‘tarish|O‘tishlarga whoosh|Effektni eshitish/);
});
test('composition props keep the same sound cues and puppet for export', () => {
  const stick = { frame: 1, action: 'toast' as const, side: 'right' as const };
  const frames = [{ num: 1, sceneNum: 1, prompt: '', src: 'image', startSec: 0, durationSec: 5, stick }];
  const sfxTracks = [{ src: 'data:audio/wav;base64,YQ==', startSec: 1, durationSec: .5, volume: .2 }];
  const audioTracks = [{ part: 1, src: 'narration', startSec: 0, durationSec: 5 }];
  const props = buildCompositionProps({ frames, audioTracks, sfxTracks, aspectRatio: '16:9' });
  assert.deepEqual(props.frames[0]?.stick, stick);
  assert.deepEqual(props.sfxTracks, sfxTracks);
  assert.deepEqual(props.audioTracks, audioTracks);
});

test('the toast puppet draws its glass and rotates the actual arm over time', () => {
  const selection = { frame: 1, action: 'toast', side: 'right' };
  Reflect.set(globalThis, 'TEST_REMOTION_FRAME', 0);
  const first = renderToString(React.createElement(StickFigure, { selection }));
  Reflect.set(globalThis, 'TEST_REMOTION_FRAME', 30);
  const second = renderToString(React.createElement(StickFigure, { selection }));
  assert.match(first, /rotate\(0 138 151\)/); assert.match(second, /rotate\(-70 138 151\)/);
  assert.match(second, /#df6666/);
  Reflect.deleteProperty(globalThis, 'TEST_REMOTION_FRAME');
});
