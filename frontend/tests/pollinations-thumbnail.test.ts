import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateBrowserThumbnail } from '../src/lib/pollinations-thumbnail';
import type { VideoIdea } from '../src/types';
const idea = { title:'The Fossils That Changed Human Origins', thumbnailConcept:'fossils', summary:'human history', thumbnailText:'ORIGINS' } as VideoIdea;

test('browser thumbnail sends only the idea to anonymous Pollinations and validates AI output', async () => {
  const old=globalThis.fetch; let calls=0;
  globalThis.fetch=async (url,options)=>{
    calls++; assert.equal(url,'https://text.pollinations.ai/openai');
    assert.equal(options?.credentials,'omit'); assert.equal(options?.referrerPolicy,'no-referrer');
    assert.match(String(options?.body),/The Fossils/); assert.doesNotMatch(String(options?.body),/authorization|api.key|access.token/i);
    return Response.json({choices:[{message:{content:JSON.stringify({thumbnail:{concept:'An ancient fossil',prompt:'A dramatic fossil discovery',colors:{primary:'not-a-color'}}})}}]});
  };
  try { const result=await generateBrowserThumbnail(idea); assert.equal(result.prompt,'A dramatic fossil discovery'); assert.equal(result.colors.primary,'#1a1a2e'); assert.equal(result.textOverlay.primary,'ORIGINS'); assert.equal(calls,1); }
  finally {globalThis.fetch=old;}
});

test('browser thumbnail respects errors and cancellation without generating twice', async () => {
  const old=globalThis.fetch; let calls=0;
  try {
    globalThis.fetch=async()=>{calls++;return new Response('',{status:402,headers:{'Retry-After':'15'}});};
    await assert.rejects(()=>generateBrowserThumbnail(idea),/15 soniyadan/); assert.equal(calls,1);
    globalThis.fetch=async()=>Response.json({choices:[{message:{content:'{"thumbnail":{"concept":"missing prompt"}}'}}]});
    await assert.rejects(()=>generateBrowserThumbnail(idea),/to‘liq/);
    const ctrl=new AbortController();ctrl.abort(); calls=0;
    globalThis.fetch=async()=>{calls++;throw new Error('unexpected');};
    await assert.rejects(()=>generateBrowserThumbnail(idea,ctrl.signal),{name:'AbortError'}); assert.equal(calls,0);
  } finally {globalThis.fetch=old;}
});

test('fallback requires explicit consent and never bypasses an experiential selection or timeout', async () => {
  const { generateThumbnailConcept } = await import('../src/lib/thumbnail-concept');
  const { saveGateway } = await import('../src/lib/experiential');
  const storage = () => { const data = new Map<string,string>(); return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}}; };
  const { webcrypto } = await import('node:crypto');
  const local=storage(),session=storage(),old=globalThis.fetch;
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  const research={niche:'history'} as any, analysis={} as any;
  let requests:string[]=[]; let confirms=0, progress=0, status='free';
  globalThis.fetch=async (url)=>{
    requests.push(String(url));
    if(String(url)==='/backend/thumbnail/generate') return status==='free' ? Response.json({success:false,code:'POLLINATIONS_THUMBNAIL_FALLBACK',message:'free provider unavailable'},{status:503}) : Response.json({success:false,code:'AI_PROVIDER_TIMEOUT',message:'timeout'},{status:504});
    return Response.json({choices:[{message:{content:'{"thumbnail":{"concept":"Fossil","prompt":"Fossil scene"}}'}}]});
  };
  const run=(accept:boolean)=>generateThumbnailConcept(idea,research,analysis,new AbortController().signal,()=>{confirms++;return accept;},()=>{progress++;});
  try {
    await assert.rejects(()=>run(false),/free provider unavailable/); assert.equal(confirms,1); assert.deepEqual(requests,['/backend/thumbnail/generate']);
    requests=[]; const result=await run(true); assert.equal(result.prompt,'Fossil scene'); assert.equal(progress,1); assert.deepEqual(requests,['/backend/thumbnail/generate','https://text.pollinations.ai/openai']);
    requests=[]; status='timeout'; await assert.rejects(()=>run(true),/timeout/); assert.deepEqual(requests,['/backend/thumbnail/generate']); assert.equal(confirms,2);
    requests=[]; status='free'; saveGateway({enabled:true,key:'fake-key',model:'model-a'}); await assert.rejects(()=>run(true),/free provider unavailable/); assert.deepEqual(requests,['/backend/thumbnail/generate']); assert.equal(confirms,2);
  } finally { globalThis.fetch=old; for(const k of ['window','localStorage','sessionStorage']) Reflect.deleteProperty(globalThis,k); }
});

test('browser concept includes brand-specific direction only for the named topic', async () => {
  const old = globalThis.fetch; const prompts: string[] = [];
  globalThis.fetch = async (_url, options) => {
    prompts.push(JSON.parse(String(options?.body)).messages[0].content);
    return Response.json({ choices: [{ message: { content: '{"thumbnail":{"concept":"A concept","prompt":"A scene"}}' } }] });
  };
  try {
    await generateBrowserThumbnail({ ...idea, title: 'The Entire History of Coca-Cola' });
    await generateBrowserThumbnail(idea);
    assert.match(prompts[0]!, /Coca-Cola contour bottle/);
    assert.match(prompts[0]!, /red-and-white Coca-Cola label/);
    assert.doesNotMatch(prompts[1]!, /Coca-Cola/);
    assert.match(prompts[1]!, /brand or product named in the topic/);
  } finally { globalThis.fetch = old; }
});


test('browser horror fallback requests text-free cinematic horror without bright documentary rules', async () => {
  const old=globalThis.fetch;let prompt='';
  globalThis.fetch=async (_url,options)=>{
    prompt=JSON.parse(String(options?.body)).messages[0].content;
    return Response.json({choices:[{message:{content:JSON.stringify({thumbnail:{concept:'Window',prompt:'A woman at a window',textOverlay:{primary:'UNWANTED'}}})}}]});
  };
  try {
    const result=await generateBrowserThumbnail({...idea,thumbnailStyle:'cinematic-horror'} as any);
    assert.match(prompt,/cinematic illustrated 2D horror/);assert.match(prompt,/No text, letters/);
    assert.doesNotMatch(prompt,/BRIGHT full-colour/);assert.equal(result.textOverlay.primary,'');assert.match(result.prompt,/cinematic hand-painted 2D animated horror/);
  } finally {globalThis.fetch=old;}
});
