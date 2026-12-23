import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import StudioCodedHorror from '../src/components/studio/StudioCodedHorror';
import { newStudioWork } from '../src/lib/unified-studio';
import { aiApi } from '../src/lib/api';

test('coded UI requires consent, leaves saved project alone and blocks stale plans',async()=>{
  // @ts-expect-error test-only jsdom
  const {JSDOM}=await import('jsdom');const {createRoot}=await import('react-dom/client');
  const dom=new JSDOM('<div id="root"></div>',{url:'https://site.test'});
  const oldWindow=globalThis.window,oldDocument=globalThis.document,oldFetch=globalThis.fetch,oldAC=(globalThis as any).AudioContext,oldAi=aiApi.horrorText;
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  dom.window.HTMLCanvasElement.prototype.getContext=(()=>null) as any;
  let consent=false,requests=0,runCount=0;dom.window.confirm=()=>consent;
  (globalThis as any).AudioContext=class {sampleRate=8000;async close(){} async decodeAudioData(){const data=new Float32Array(8000*60);return {sampleRate:8000,duration:60,length:data.length,numberOfChannels:1,getChannelData:()=>data};}};
  globalThis.fetch=async (url)=>{assert.match(String(url),/^data:audio/);requests++;return new Response(new Uint8Array([1]));};
  aiApi.horrorText=async()=>{requests++;return '[{"name":"Ada","role":"hero","gender":"female"},{"name":"Ghost","role":"ghost","gender":"female"}]';};
  const work=newStudioWork('coded-ui',{language:'en',voice:'v',rate:0,pitch:0,volume:0},'');work.niche='horror';work.durationMinutes=1;
  work.script={title:'Door',hook:'Knock',structure:[{part:1,audio:'Ada opens the door.',content:''}]} as any;
  work.voiceover={parts:[{part:1,text:'Ada opens the door.',audioUrl:'data:audio/wav;base64,AQ==',chunks:1}]} as any;
  work.media=[{id:'saved',base64:'c2F2ZWQ=',mimeType:'image/png',isVideo:false}] as any;
  const original=structuredClone(work);const {act}=React;const root=createRoot(dom.window.document.getElementById('root')!);
  const runTask=async(_kind:string,fn:(report:(s:string)=>void)=>Promise<void>)=>{runCount++;await fn(()=>{});};
  const render=(w:typeof work)=>root.render(<StudioCodedHorror work={w} mode="server" onModeChange={()=>{}} runTask={runTask} disabled={false} active={false} progress=""/>);
  const button=(text:string)=>Array.from(dom.window.document.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b=>b.textContent?.includes(text))!;
  try {
    await act(async()=>render(work));await act(async()=>button('rejasini tayyorlash').click());assert.equal(runCount,0);assert.equal(requests,0);
    consent=true;await act(async()=>{button('rejasini tayyorlash').click();await new Promise(r=>setTimeout(r,120));});
    assert.equal(runCount,1);assert.equal(requests,2);assert.deepEqual(work,original);
    assert.equal(button('MP4 yaratish').disabled,false);
    await act(async()=>render({...work,durationMinutes:2}));
    assert.equal(button('MP4 yaratish').disabled,true);assert.match(dom.window.document.body.textContent!,/rejasini qayta tayyorlang/);
  } finally {
    await act(async()=>root.unmount());dom.window.close();globalThis.fetch=oldFetch;aiApi.horrorText=oldAi;
    if(oldAC)(globalThis as any).AudioContext=oldAC;else Reflect.deleteProperty(globalThis,'AudioContext');
    if(oldWindow)globalThis.window=oldWindow;else Reflect.deleteProperty(globalThis,'window');
    if(oldDocument)globalThis.document=oldDocument;else Reflect.deleteProperty(globalThis,'document');
    Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  }
});
