import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import 'fake-indexeddb/auto';
import ManualTopicEntry from '../src/components/studio/ManualTopicEntry';
import { manualTitleIdea, manualTitleWork } from '../src/lib/manual-topic';
import { newStudioWork, loadStudioWork, restoreStudioWorkIfMissing, saveStudioWork } from '../src/lib/unified-studio';

const voice = { language: 'en' as const, voice: 'Bodi', rate: 0, pitch: 0, volume: 0 };
test('manual title becomes the actual selected topic without fabricated research or AI results', () => {
  const work = manualTitleWork('manual-1', voice, 'original style', 'vault_verse', '  Buyuk  Ipak   yo‘li  ');
  assert.equal(work.idea?.title, 'Buyuk Ipak yo‘li');
  assert.equal(work.ideaOrigin, 'manual'); assert.equal(work.researchProvider, 'manual');
  assert.equal(work.research?.manualTopic, true); assert.equal(work.research?.videoCount, 0);
  assert.deepEqual(work.research?.videos, []); assert.equal(work.analysis?.metrics.model, 'manual-topic-no-analysis');
  assert.equal(work.durationMinutes, 10); assert.equal(work.flowStarted, false);
  assert.equal(work.script, undefined); assert.equal(work.voiceover, undefined); assert.deepEqual(work.media, []);
  assert.throws(() => manualTitleIdea('  '), /3–200/);
  assert.throws(() => manualTitleIdea('x'.repeat(201)), /3–200/);
  assert.throws(() => manualTitleWork('', voice, '', 'history', 'A proper title'), /raqami/);
});

test('manual work is insert-only, does not replace an existing work or saved images', async () => {
  const existing = newStudioWork('manual-existing', voice, 'style');
  existing.media = Array.from({ length: 73 }, (_, i) => ({ id: `1-${i}`, base64: `old${i}`, mimeType: 'image/png', isVideo: false }));
  const snapshot = structuredClone(existing); await saveStudioWork(existing);
  const collision = manualTitleWork(existing.id, voice, 'style', 'vault_verse', 'A new topic');
  assert.equal(await restoreStudioWorkIfMissing(collision), false);
  assert.deepEqual(await loadStudioWork(existing.id), snapshot);
  const separate = manualTitleWork('manual-separate', voice, 'style', 'vault_verse', 'A different topic');
  assert.equal(await restoreStudioWorkIfMissing(separate), true);
  assert.equal((await loadStudioWork('manual-separate'))?.idea?.title, 'A different topic');
  assert.deepEqual(await loadStudioWork(existing.id), snapshot);
});

test('entry is visible and states that it creates a separate work before AI starts', () => {
  const html = renderToString(<ManualTopicEntry disabled={false} onContinue={async () => {}} />);
  assert.match(html, /Video sarlavhasi/); assert.match(html, /Shu sarlavha bilan davom etish/);
  assert.match(html, /YouTube tahlili o‘tkazilmaydi/); assert.match(html, /keyingi bosqichda tasdiqlab/);
});

test('entry requires a title and only invokes the explicit handler when clicked', async () => {
  // @ts-expect-error test-only jsdom
  const { JSDOM } = await import('jsdom');
  const { act } = React;
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://site.test' });
  const priorWindow = globalThis.window, priorDocument = globalThis.document;
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const calls: string[] = []; const root = createRoot(dom.window.document.getElementById('root')!);
  try {
    await act(async () => root.render(<ManualTopicEntry disabled={false} onContinue={async title => { calls.push(title); }} />));
    const input = dom.window.document.querySelector('input') as HTMLInputElement;
    const button = dom.window.document.querySelector('button') as HTMLButtonElement;
    assert.equal(button.disabled, true); assert.deepEqual(calls, []);
    const setValue = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => { setValue.call(input, '  My own video topic  '); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })); input.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
    await act(async () => button.click());
    assert.deepEqual(calls, ['My own video topic']);
  } finally {
    await act(async () => root.unmount()); dom.window.close();
    if (priorWindow) globalThis.window = priorWindow; else Reflect.deleteProperty(globalThis, 'window');
    if (priorDocument) globalThis.document = priorDocument; else Reflect.deleteProperty(globalThis, 'document');
    Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
  }
});
