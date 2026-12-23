import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import 'fake-indexeddb/auto';
import { renderToString } from 'react-dom/server';
import ReferenceHorrorPage from '../src/app/dashboard/horror/reference/page';

test('reference page honestly labels manual handoff and unavailable renderer', () => {
  const markup = renderToString(React.createElement(ReferenceHorrorPage));
  assert.match(markup, /Server AI yoki WebLLM/);
  assert.match(markup, /to‘liq video hali tayyor emas/);
  assert.match(markup, /Flow ishlatmaydi/);
  assert.match(markup, /Alohida ish yaratish/);
  assert.doesNotMatch(markup, /MP4 yuklab olish|Animatsiyani yaratish/);
});

test('reference AI drafts require consent and do not overwrite persisted projects or failed drafts', async () => {
  // @ts-expect-error test-only jsdom
  const { JSDOM } = await import('jsdom');
  const { aiApi } = await import('../src/lib/api');
  const { newReferenceProject } = await import('../src/lib/horror2d/reference-workflow');
  const { saveReferenceProject, listReferenceProjects } = await import('../src/lib/horror2d/reference-store');
  const original = aiApi.horrorText;
  const initial = newReferenceProject('reference-ai-ui-test','landscape','en',120);
  await saveReferenceProject(initial,null);
  let calls = 0, fail = false, confirmations = 0;
  aiApi.horrorText = async () => {
    calls++;
    if (fail) throw new Error('Service unavailable');
    return JSON.stringify(Array.from({length:3},(_,i)=>({title:`Idea ${i}`,hook:'A strange voice in the night',thumbnailText:'NIGHT VOICE'})));
  };
  const {act} = React;
  const dom = new JSDOM('<div id="root"></div>',{url:'https://site.test'});
  const oldWindow=globalThis.window, oldDocument=globalThis.document, oldSelf=Object.getOwnPropertyDescriptor(globalThis,'self');
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,self:dom.window,IS_REACT_ACT_ENVIRONMENT:true});
  dom.window.confirm=()=>{confirmations++;return true;};
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(dom.window.document.getElementById('root')!);
  const flush=()=>new Promise(resolve=>setTimeout(resolve,25));
  const findButton=(text:string)=>Array.from(dom.window.document.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b=>b.textContent?.includes(text));
  try {
    await act(async()=>{root.render(React.createElement(ReferenceHorrorPage));});
    await act(async()=>{await flush();});
    await act(async()=>{findButton('Yangi mavzu')!.click();await flush();});
    assert.ok(findButton('AI bilan g‘oyalar yaratish'));
    await act(async()=>{findButton('AI bilan g‘oyalar yaratish')!.click();await flush();});
    assert.equal(calls,1);assert.equal(confirmations,1);
    assert.ok(dom.window.document.body.textContent?.includes('Idea 0'));
    assert.deepEqual((await listReferenceProjects()).find(p=>p.id===initial.id),initial);
    fail=true;
    await act(async()=>{findButton('AI bilan g‘oyalar yaratish')!.click();await flush();});
    assert.equal(calls,2);assert.equal(confirmations,3); // replacement plus server consent
    assert.ok(dom.window.document.body.textContent?.includes('Idea 0'));
    assert.ok(dom.window.document.body.textContent?.includes('Service unavailable'));
    assert.deepEqual((await listReferenceProjects()).find(p=>p.id===initial.id),initial);
  } finally {
    await act(async()=>root.unmount());dom.window.close();aiApi.horrorText=original;
    if(oldWindow) globalThis.window=oldWindow; else Reflect.deleteProperty(globalThis,'window');
    if(oldDocument) globalThis.document=oldDocument; else Reflect.deleteProperty(globalThis,'document');
    if(oldSelf) Object.defineProperty(globalThis,'self',oldSelf); else Reflect.deleteProperty(globalThis,'self');
    Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  }
});
