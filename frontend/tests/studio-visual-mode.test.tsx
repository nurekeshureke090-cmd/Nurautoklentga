import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import 'fake-indexeddb/auto';
import StudioVisualMode from '../src/components/studio/StudioVisualMode';
import { canStartImageFlow, confirmHorrorImageFlow, studioVisualMode } from '../src/lib/studio-visual-mode';
import { newStudioWork, saveStudioWork, loadStudioWork } from '../src/lib/unified-studio';

const prompts = [{ id: '1-0', prompt: 'A still image', mode: 'image' as const }, { id: '1-1', prompt: 'Another image', mode: 'image' as const }];
test('old and image-only works stay on the image bridge; Veo is never sent through it', () => {
  assert.equal(studioVisualMode(undefined), 'images');
  assert.equal(canStartImageFlow(undefined, prompts), true);
  assert.equal(canStartImageFlow('images', prompts), true);
  assert.equal(canStartImageFlow('veo', prompts), false);
  assert.equal(canStartImageFlow('unknown', prompts), false);
  assert.equal(canStartImageFlow('images', []), false);
  assert.equal(canStartImageFlow('images', [{ ...prompts[0]!, mode: 'video' }]), false);
});

test('image and Veo choices are distinct, and Veo incompleteness is explicit', () => {
  const image = renderToString(<StudioVisualMode value="images" disabled={false} onChange={() => {}} />);
  assert.match(image, /Faqat rasmlar/); assert.match(image, /Veo 3.1 Lite va rasmlar/);
  assert.match(image, /Veo avtomatik ishlatilmaydi/);
  const veo = renderToString(<StudioVisualMode value="veo" disabled={false} onChange={() => {}} />);
  assert.match(veo, /avtomatik Flow yuborish hali tayyor emas/);
  assert.match(veo, /avtomatik almashtirilmaydi/);
});

test('choice is persisted without changing any prompts, images or other work', async () => {
  const voice = { language: 'en' as const, voice: 'v', rate: 0, pitch: 0, volume: 0 };
  const original = newStudioWork('mode-original', voice, 'style');
  original.prompts = prompts; original.media = Array.from({ length: 73 }, (_, i) => ({ id: `1-${i}`, mimeType: 'image/png', base64: `x${i}`, isVideo: false }));
  const before = structuredClone(original); await saveStudioWork(original);
  const separate = newStudioWork('mode-separate', voice, 'style'); separate.prompts = prompts;
  await saveStudioWork({ ...separate, visualMode: 'veo' });
  assert.equal((await loadStudioWork(separate.id))?.visualMode, 'veo');
  assert.deepEqual((await loadStudioWork(separate.id))?.prompts, prompts);
  assert.deepEqual(await loadStudioWork(original.id), before);
});

test('choosing an option invokes selection only and never starts generation', async () => {
  // @ts-expect-error test-only jsdom
  const { JSDOM } = await import('jsdom');
  const { createRoot } = await import('react-dom/client');
  const { act } = React;
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://site.test' });
  const priorWindow = globalThis.window, priorDocument = globalThis.document;
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const changes: string[] = []; const root = createRoot(dom.window.document.getElementById('root')!);
  try {
    await act(async () => root.render(<StudioVisualMode value="images" disabled={false} onChange={mode => changes.push(mode)} />));
    const veo = dom.window.document.querySelector('input[value="veo"]') as HTMLInputElement;
    await act(async () => veo.click());
    assert.deepEqual(changes, ['veo']);
  } finally {
    await act(async () => root.unmount()); dom.window.close();
    if (priorWindow) globalThis.window = priorWindow; else Reflect.deleteProperty(globalThis, 'window');
    if (priorDocument) globalThis.document = priorDocument; else Reflect.deleteProperty(globalThis, 'document');
    Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
  }
});


test('Horror Flow images need explicit consent and do not claim to be coded animation', () => {
  let calls=0, message='';
  const reject=(value:string)=>{calls++;message=value;return false;};
  assert.equal(confirmHorrorImageFlow('horror',reject),false);assert.equal(calls,1);
  assert.match(message,/statik rasmlarni yaratadi/);assert.match(message,/hali saytga ulanmagan/);
  assert.equal(confirmHorrorImageFlow('horror_espanol',()=>true),true);
  assert.equal(confirmHorrorImageFlow('vault_verse',reject),true);assert.equal(calls,1);
});
