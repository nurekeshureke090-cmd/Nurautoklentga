import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import 'fake-indexeddb/auto';
import HorrorPage from '../src/app/dashboard/horror/page';

test('saved Horror script opens with Piper controls and does not require AI Studio',async()=>{
  // @ts-expect-error test-only jsdom
  const {JSDOM}=await import('jsdom');const {createRoot}=await import('react-dom/client');
  const dom=new JSDOM('<div id="root"></div>',{url:'https://site.test'});
  const oldWindow=globalThis.window,oldDocument=globalThis.document,oldLocal=globalThis.localStorage,oldSelf=globalThis.self;
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,self:dom.window,IS_REACT_ACT_ENVIRONMENT:true});
  const project={id:'ui-piper',createdAt:1,language:'en',style:'cutout_ink',format:'film',minutes:10,ideas:[],outline:[],idea:{title:'Old door',subgenre:'family_secret',format:'film',hook:'Knock',twistHint:''},script:'The old door is open.',cast:[],shots:[]};
  dom.window.localStorage.setItem('nurauto.horror.v1',JSON.stringify([project]));
  const {act}=React;const root=createRoot(dom.window.document.getElementById('root')!);
  try {
    await act(async()=>root.render(<HorrorPage/>));
    await act(async()=>{await new Promise(r=>setTimeout(r,100));});
    const body=dom.window.document.body.textContent!;
    assert.match(body,/Piper orqali ovoz yaratish/);assert.match(body,/Piper Norman/);
    assert.doesNotMatch(body,/AI Studio orqali ovoz/);
    assert.match(body,/Tarang: gaplar orasida pauza/);assert.match(body,/haqiqiy qo‘rquv hissi/);
    assert.ok(Array.from(dom.window.document.querySelectorAll('select') as NodeListOf<HTMLSelectElement>).some(select => select.value === 'suspense'));
    const btn=Array.from(dom.window.document.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(x=>x.textContent?.includes('Piper orqali ovoz yaratish'))!;
    assert.equal(btn.disabled,false);assert.equal((dom.window.document.querySelector('textarea') as HTMLTextAreaElement).value,project.script);
    const saved=JSON.parse(dom.window.localStorage.getItem('nurauto.horror.v1')!);assert.equal(saved[0].script,project.script);
  } finally {
    await act(async()=>root.unmount());dom.window.close();
    if(oldWindow)globalThis.window=oldWindow;else Reflect.deleteProperty(globalThis,'window');
    if(oldDocument)globalThis.document=oldDocument;else Reflect.deleteProperty(globalThis,'document');
    if(oldLocal)globalThis.localStorage=oldLocal;else Reflect.deleteProperty(globalThis,'localStorage');
    if(oldSelf)globalThis.self=oldSelf;else Reflect.deleteProperty(globalThis,'self');
    Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  }
});
