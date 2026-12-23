import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import StudioThumbnail from '../src/components/studio/StudioThumbnail';
import { newStudioWork } from '../src/lib/unified-studio';
import { newThumbnailDraft } from '../src/lib/studio-thumbnail';

const voice={language:'en' as const,voice:'v',rate:0,pitch:0,volume:0};

test('Horror UI sends a cinematic, text-free prompt only after consent and archives the old picture',async()=>{
  // @ts-expect-error test-only jsdom
  const { JSDOM }=await import('jsdom');
  const {createRoot}=await import('react-dom/client');
  const dom=new JSDOM('<div id="root"></div>',{url:'https://site.test'});
  const previousWindow=globalThis.window,previousDocument=globalThis.document,oldFetch=globalThis.fetch;
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  const work=newStudioWork('thumbnail-ui-horror',voice,'');work.niche='horror';
  work.idea={title:'A strange person at the window'} as any;
  work.thumbnail={...newThumbnailDraft('UNWANTED'),prompt:'Woman in a room',imageUrl:'data:image/png;base64,b2xk'};
  work.media=[{id:'saved',base64:'c2F2ZWQ=',mimeType:'image/png',isVideo:false}];
  const old=structuredClone(work);const updates:any[]=[];let imagePrompt='',calls=0, consent=false;
  dom.window.confirm=()=>consent;
  globalThis.fetch=async (url,options)=>{
    calls++;assert.equal(url,'/api/image-gen');imagePrompt=JSON.parse(String(options?.body)).prompt;
    return Response.json({success:true,data:{imageUrl:'data:image/png;base64,bmV3',provider:'mock'}});
  };
  const {act}=React;const root=createRoot(dom.window.document.getElementById('root')!);
  const button=()=>Array.from(dom.window.document.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b=>b.textContent?.includes('Shu yerda rasm yaratish'))!;
  try {
    await act(async()=>root.render(<StudioThumbnail work={work} update={async patch=>{updates.push(patch);}} runTask={async (_kind,task)=>task(()=>{})} disabled={false} active={false} progress=""/>));
    const select=dom.window.document.querySelector('select') as HTMLSelectElement;
    assert.equal(select.value,'cinematic-horror');
    await act(async()=>button().click());assert.equal(calls,0);assert.equal(updates.length,0);
    consent=true;await act(async()=>{button().click();await new Promise(resolve=>setTimeout(resolve,15));});
    assert.equal(calls,1);assert.match(imagePrompt,/hand-painted 2D animated horror/);assert.match(imagePrompt,/strange person at the window/i);
    assert.match(imagePrompt,/No text, letters/);assert.doesNotMatch(imagePrompt,/Write exactly/);
    const patch=updates.at(-1)!;assert.equal(patch.thumbnail.imageUrl,'data:image/png;base64,bmV3');
    assert.equal(patch.thumbnailVersions[0].imageUrl,old.thumbnail!.imageUrl);assert.deepEqual(work,old);
  } finally {
    await act(async()=>root.unmount());dom.window.close();globalThis.fetch=oldFetch;
    if(previousWindow)globalThis.window=previousWindow;else Reflect.deleteProperty(globalThis,'window');
    if(previousDocument)globalThis.document=previousDocument;else Reflect.deleteProperty(globalThis,'document');
    Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  }
});
