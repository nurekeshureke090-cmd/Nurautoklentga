import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST } from '../src/app/api/visual-match/route';
import { suggestCinematicCards, mergeSuggestedCards } from '../src/lib/auto-cinematic-cards';
import type { ImageOrderSlot } from '../src/lib/image-order';

const slots: ImageOrderSlot[] = [
  {part:1,shot:0,src:'data:image/png;base64,YQ==',prompt:'fossil'},
  {part:1,shot:1,src:'data:video/mp4;base64,YQ==',prompt:'movie'},
  {part:2,shot:0,src:'data:image/png;base64,Yg==',prompt:'archaeologist'},
  {part:2,shot:1,src:'data:image/png;base64,Yw==',prompt:'rock layers'},
];

test('real image descriptions are used to choose cards, excluding videos and preserving original IDs', async () => {
  const actions:string[]=[];let progress=0;
  const request:typeof fetch=async (_url, init)=>{
    const body=JSON.parse(String(init?.body)); actions.push(body.action);
    if(body.action==='describe') {
      assert.deepEqual(body.images.map((x:any)=>x.id),[1,3,4]);
      assert.ok(body.images.every((x:any)=>x.data==='YWJj'));
      return Response.json({success:true,images:[{id:1,description:'Fossil on left'}, {id:3,description:'Archaeologist on right'}, {id:4,description:'Rock strata'}]});
    }
    assert.equal(body.action,'suggest-cards'); assert.deepEqual(body.frames.map((x:any)=>x.id),[1,3,4]);
    assert.match(body.frames[0].description,/Fossil/); assert.equal(body.frames[2].prompt,'rock layers');
    return Response.json({success:true,cards:[{target:3,source:1,side:'left',confidence:0.9}]});
  };
  const cards=await suggestCinematicCards({slots,provider:'groq',key:'fake',signal:new AbortController().signal,request,thumbnail:async()=> 'YWJj',onProgress:(done,total)=>{progress=done;assert.equal(total,3);}});
  assert.deepEqual(actions,['describe','suggest-cards']); assert.equal(progress,3);
  assert.deepEqual(cards,[{target:3,source:1,side:'left',style:'light'}]);
  const existing=[{target:3,source:4,side:'right',style:'neon'}] as const;
  assert.deepEqual(mergeSuggestedCards(existing,cards),existing);
});

test('invalid AI pairs and cancellation do not create cards', async () => {
  let calls=0;
  const request:typeof fetch=async (_url,init)=>{
    calls++;const body=JSON.parse(String(init?.body));
    return body.action==='describe' ? Response.json({success:true,images:body.images.map((x:any)=>({id:x.id,description:'a picture'}))}) : Response.json({success:true,cards:[{target:1,source:1,side:'left',confidence:1}]});
  };
  await assert.rejects(()=>suggestCinematicCards({slots,provider:'gemini',key:'fake',signal:new AbortController().signal,request,thumbnail:async()=> 'YWJj'}),/noto‘g‘ri kartalar/);
  const controller=new AbortController(); controller.abort(); calls=0;
  await assert.rejects(()=>suggestCinematicCards({slots,provider:'gemini',key:'fake',signal:controller.signal,request,thumbnail:async()=> 'YWJj'}),{name:'AbortError'});
  assert.equal(calls,0);
});

test('vision endpoint rejects self-pairs and filters low-confidence suggestions', async () => {
  const old=globalThis.fetch; let output:any={cards:[{target:1,source:2,side:'right',confidence:0.6}]};
  globalThis.fetch=async (_url,init)=>{
    const body=JSON.parse(String(init?.body));
    assert.match(body.contents[0].parts[0].text,/visual descriptions/);
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(output)}]}}]});
  };
  const req=()=>new NextRequest('http://localhost/api/visual-match',{method:'POST',body:JSON.stringify({action:'suggest-cards',provider:'gemini',key:'fake',frames:[{id:1,description:'skull',prompt:'skull'},{id:2,description:'fossil',prompt:'fossil'}]})});
  try {
    let res=await POST(req()); assert.equal(res.status,200); assert.deepEqual((await res.json()).cards,[]);
    output={cards:[{target:1,source:1,side:'left',confidence:0.99}]}; res=await POST(req()); assert.equal(res.status,500); assert.match((await res.json()).message,/o‘zgartirilmadi/);
    output={cards:[{target:1,source:2,side:'left',confidence:0.95}]}; res=await POST(req()); assert.equal(res.status,200); assert.equal((await res.json()).cards[0].source,2);
  } finally {globalThis.fetch=old;}
});
