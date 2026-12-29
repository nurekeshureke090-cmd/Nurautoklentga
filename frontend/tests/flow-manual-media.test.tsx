import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import 'fake-indexeddb/auto';
import { appendExplicitFlowMedia } from '../src/lib/flow-manual-media';
import { newStudioWork, saveStudioWork, loadStudioWork } from '../src/lib/unified-studio';
import StudioFlowManualMedia from '../src/components/studio/StudioFlowManualMedia';

const voice = { language: 'en' as const, voice: 'v', rate: 0, pitch: 0, volume: 0 };
function work() {
  const w = newStudioWork('manual-test', voice, '');
  w.flowStarted = true;
  w.prompts = [{ id: '1-0', prompt: 'Existing image', mode: 'image' }, { id: '1-1', prompt: 'Video scene', mode: 'image' }];
  w.media = [{ id: '1-0', base64: 'YQ==', mimeType: 'image/png', isVideo: false }];
  return w;
}

test('explicit manual media is append-only, bound to a work and a missing slot', async () => {
  const w = work(); const before = structuredClone(w); await saveStudioWork(w);
  const clip = { id: '1-1', base64: 'data:video/webm;base64,YQ==', mimeType: 'video/webm', isVideo: true };
  assert.deepEqual(appendExplicitFlowMedia(w, w.id, clip), [...w.media, clip]);
  assert.throws(() => appendExplicitFlowMedia(w, 'different', clip), /almashtirilmadi/);
  assert.throws(() => appendExplicitFlowMedia(w, w.id, { ...clip, id: '1-0' }), /almashtirilmadi/);
  assert.throws(() => appendExplicitFlowMedia(w, w.id, { ...clip, id: 'not-a-frame' }), /almashtirilmadi/);
  assert.throws(() => appendExplicitFlowMedia(w, w.id, { ...clip, isVideo: false }), /noto‘g‘ri/);
  assert.throws(() => appendExplicitFlowMedia(w, w.id, { ...clip, mimeType: 'video/mp4' }), /noto‘g‘ri/);
  assert.deepEqual(w, before); assert.deepEqual(await loadStudioWork(w.id), before);
});

test('manual recovery lists only empty slots, never starts Flow', () => {
  const w = work();
  const html = renderToString(<StudioFlowManualMedia work={w} disabled={false} onAdd={async () => {}} />);
  assert.match(html, /Video scene/); assert.doesNotMatch(html, /Existing image/);
  assert.match(html, /Bu Flow’da yangi generatsiya boshlamaydi/);
  assert.match(html, /video\/mp4/); assert.match(html, /video\/webm/);
  assert.equal(renderToString(<StudioFlowManualMedia work={{ ...w, flowStarted: false }} disabled={false} onAdd={async () => {}} />), '');
});

test('manual recovery requires a chosen slot, file and explicit confirmation', async () => {
  // @ts-expect-error test-only jsdom
  const { JSDOM } = await import('jsdom');
  const { createRoot } = await import('react-dom/client');
  const { act } = React;
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://site.test' });
  const previous = { window: globalThis.window, document: globalThis.document, FileReader: globalThis.FileReader };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, FileReader: dom.window.FileReader, IS_REACT_ACT_ENVIRONMENT: true });
  const calls: unknown[] = []; const root = createRoot(dom.window.document.getElementById('root')!);
  try {
    await act(async () => root.render(<StudioFlowManualMedia work={work()} disabled={false} onAdd={async item => { calls.push(item); }} />));
    const select = dom.window.document.querySelector('select') as HTMLSelectElement;
    const input = dom.window.document.querySelector('input[type=file]') as HTMLInputElement;
    const button = dom.window.document.querySelector('button')!;
    assert.equal(button.disabled, true);
    const file = new dom.window.File(['abc'], 'sample.webm', { type: 'video/webm' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    await act(async () => { select.value = '1-1'; select.dispatchEvent(new dom.window.Event('change', { bubbles: true })); input.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
    dom.window.confirm = () => false; await act(async () => button.click()); assert.deepEqual(calls, []);
    dom.window.confirm = () => true; await act(async () => { button.click(); await new Promise(resolve => setTimeout(resolve, 25)); });
    assert.deepEqual(calls, [{ id: '1-1', base64: 'data:video/webm;base64,YWJj', mimeType: 'video/webm', isVideo: true }]);
  } finally {
    await act(async () => root.unmount()); dom.window.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) Reflect.deleteProperty(globalThis, key); else Reflect.set(globalThis, key, value); }
    Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
  }
});


test('history manual import is opt-in before Flow and never submits a Flow job', () => {
  const w = {...work(), flowStarted: false};
  const html = renderToString(<StudioFlowManualMedia work={w} allowBeforeFlow disabled={false} onAdd={async () => {}} />);
  assert.match(html, /Video scene/); assert.doesNotMatch(html, /Existing image/);
  assert.match(html, /Bu Flow’da yangi generatsiya boshlamaydi/);
});
