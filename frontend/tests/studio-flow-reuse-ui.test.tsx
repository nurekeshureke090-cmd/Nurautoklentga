import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import StudioFlowResume from '../src/components/studio/StudioFlowResume';
import { newStudioWork } from '../src/lib/unified-studio';

const voice = { language: 'en' as const, voice: 'v', rate: 0, pitch: 0, volume: 0 };
test('existing image reuse offers both source and missing target without requiring Flow candidates', () => {
  const work = newStudioWork('reuse-ui', voice, '');
  work.flowStarted = true;
  work.prompts = [ { id: '1-0', prompt: 'First scene', mode: 'image' }, { id: '1-1', prompt: 'Missing scene', mode: 'image' } ];
  work.media = [{ id: '1-0', base64: 'YQ==', mimeType: 'image/png', isVideo: false }];
  const html = renderToString(<StudioFlowResume work={work} disabled={false} onMedia={async () => {}} onReuse={async () => {}} onComplete={async () => {}} />).replace(/<!-- -->/g, '');
  assert.match(html, /Bor rasmdan foydalanish/);
  assert.match(html, /1-kadr · First scene/);
  assert.match(html, /2-kadr · Missing scene/);
  assert.match(html, /Tanlangan bor rasmni qo‘llash/);
  assert.match(html, /Bu yangi rasm yaratmaydi/);
});

test('reuse requires explicit confirmation and sends only the selected source and target', async () => {
  // @ts-expect-error jsdom is used only by this test and has no installed type declarations.
  const { JSDOM } = await import('jsdom');
  const { createRoot } = await import('react-dom/client');
  const { act } = React;
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://site.test' });
  const priorWindow = globalThis.window, priorDocument = globalThis.document;
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const work = newStudioWork('reuse-interaction', voice, '');
  work.flowStarted = true;
  work.prompts = [{ id: '1-0', prompt: 'A', mode: 'image' }, { id: '1-1', prompt: 'B', mode: 'image' }, { id: '1-2', prompt: 'C', mode: 'image' }];
  work.media = [{ id: '1-0', base64: 'YQ==', mimeType: 'image/png', isVideo: false }];
  const calls: string[][] = []; let confirmations = 0, complete = 0;
  const root = createRoot(dom.window.document.getElementById('root')!);
  try {
    await act(async () => root.render(<StudioFlowResume work={work} disabled={false} onMedia={async () => { throw new Error('Unexpected Flow media'); }} onReuse={async (...args) => { calls.push(args); }} onComplete={async () => { complete++; }} />));
    const source = dom.window.document.querySelector('select[aria-label="Qaysi saqlangan rasmdan foydalanish"]') as HTMLSelectElement;
    const target = dom.window.document.querySelector('select[aria-label="Qaysi bo‘sh kadrga qo‘yish"]') as HTMLSelectElement;
    await act(async () => { source.value = '1-0'; source.dispatchEvent(new dom.window.Event('change', { bubbles: true })); target.value = '1-2'; target.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
    assert.equal(dom.window.document.querySelector('img')?.getAttribute('src'), 'data:image/png;base64,YQ==');
    const button = [...dom.window.document.querySelectorAll('button')].find(b => b.textContent?.includes('Tanlangan bor rasmni'))!;
    dom.window.confirm = () => { confirmations++; return false; };
    await act(async () => button.click());
    assert.equal(confirmations, 1); assert.deepEqual(calls, []);
    dom.window.confirm = () => { confirmations++; return true; };
    await act(async () => button.click());
    assert.deepEqual(calls, [['1-0', '1-2']]); assert.equal(complete, 0);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    if (priorWindow) globalThis.window = priorWindow; else Reflect.deleteProperty(globalThis, 'window');
    if (priorDocument) globalThis.document = priorDocument; else Reflect.deleteProperty(globalThis, 'document');
    Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
  }
});
