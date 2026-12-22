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

test('studio exposes explicit stickman, imported motion and sound controls', () => {
  const html = renderToString(React.createElement(StudioEffects, {
    slots: [{ part: 1, shot: 0, src: 'data:image/png;base64,YQ==', prompt: 'scene' }],
    figures: [], cues: [], clips: [], disabled: false,
    onFigures: () => {}, onCues: () => {}, onClip: async () => {},
  }));
  assert.match(html, /alohida chizilgan qahramon/);
  assert.match(html, /Qadah ko‘tarish/);
  assert.match(html, /Tayyor harakatli videoni/);
  assert.match(html, /Ovoz effektlari/);
  assert.match(html, /Whoosh/);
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

test('effect controls only add the selected puppet and a frame-timed cue on request', async () => {
  // @ts-expect-error jsdom is a test dependency without bundled declarations.
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://site.test' });
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  const addedFigures: any[] = [], addedCues: any[] = [];
  try {
    await React.act(async () => root.render(React.createElement(StudioEffects, {
      slots: [{ part: 1, shot: 0, src: 'data:image/png;base64,YQ==', prompt: 'scene' }],
      figures: [], cues: [], clips: [], disabled: false,
      onFigures: (figures: any) => addedFigures.push(figures), onCues: (cues: any) => addedCues.push(cues), onClip: async () => { throw new Error('unexpected video write'); },
    })));
    const button = (text: string) => [...dom.window.document.querySelectorAll('button')].find(b => b.textContent?.includes(text))!;
    assert.deepEqual(addedFigures, []); assert.deepEqual(addedCues, []);
    const selects = dom.window.document.querySelectorAll('select');
    await React.act(async () => { const action = selects[1]!; action.value = 'toast'; action.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
    await React.act(async () => button('Shu kadrga stickman').click());
    assert.deepEqual(addedFigures, [[{ frame: 1, action: 'toast', side: 'right' }]]);
    await React.act(async () => button('#1 kadrga qo‘shish').click());
    assert.deepEqual(addedCues, [[{ frame: 1, name: 'whoosh', offsetSec: 0, volume: 0.2 }]]);
  } finally {
    await React.act(async () => root.unmount()); dom.window.close();
    if (previousWindow) globalThis.window = previousWindow; else Reflect.deleteProperty(globalThis, 'window');
    if (previousDocument) globalThis.document = previousDocument; else Reflect.deleteProperty(globalThis, 'document');
    Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
  }
});
