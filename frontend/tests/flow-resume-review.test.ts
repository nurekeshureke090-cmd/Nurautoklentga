import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { reviewFlowImages, supportsFlowResume } from '../src/lib/flow-resume';
import { appendMissingFlowMedia } from '../src/lib/flow-missing';
import { newStudioWork, saveStudioWork, loadStudioWork } from '../src/lib/unified-studio';
import 'fake-indexeddb/auto';
const png = (id: string) => Buffer.from(`image-${id}`).toString('base64');
const media = (id: string) => ({id, base64: png(id), mimeType:'image/png', isVideo:false});
const voice = { language:'en' as const, voice:'v', volume:0, pitch:0, rate:0 };
test('append recovery never overwrites saved 73 images, even on duplicate or wrong project', async () => {
  const work = newStudioWork('resume-save', voice, '');
  work.prompts = Array.from({length:78}, (_,i) => ({id:`id-${i+1}`,prompt:`scene ${i+1}`,mode:'image' as const}));
  work.media = work.prompts.slice(0,73).map(p => media(p.id));
  await saveStudioWork(work);
  const recovered = appendMissingFlowMedia(work, work.id, [media('id-74')]);
  assert.equal(recovered.length,74); assert.deepEqual(recovered.slice(0,73),work.media);
  assert.throws(() => appendMissingFlowMedia(work, work.id, [media('id-1')]), /almashtirilmadi/);
  assert.throws(() => appendMissingFlowMedia(work, 'other', [media('id-74')]), /o‘zgargan/);
  assert.throws(() => appendMissingFlowMedia(work, work.id, [media('id-74'),media('id-74')]), /almashtirilmadi/);
  assert.deepEqual((await loadStudioWork(work.id))?.media,work.media);
});
test('review protocol accepts only matching candidate events and starts no generation', async () => {
  assert.equal(supportsFlowResume('1.17.0'),false); assert.equal(supportsFlowResume('1.18.0'),true);
  const prior=globalThis.window, listeners=new Set<(e:any)=>void>(), messages:any[]=[];
  const win:any={location:{origin:'https://site.test'},addEventListener:(_t:string,fn:any)=>listeners.add(fn),removeEventListener:(_t:string,fn:any)=>listeners.delete(fn),postMessage:(m:any)=>messages.push(m)};
  Object.assign(globalThis,{window:win});
  try {
    const candidates:any[]=[]; const run=reviewFlowImages(['abc'],{onCandidate:item=>candidates.push(item)});
    assert.equal(messages[0].type,'RESUME_REVIEW'); assert.equal(messages.some(m=>m.type==='START'),false);
    const send=(data:any,origin='https://site.test')=>listeners.forEach(fn=>fn({source:win,origin,data:{source:'nurauto-ext',jobId:messages[0].jobId,...data}}));
    send({type:'CANDIDATE',id:'1',base64:png('a'),mimeType:'image/png'},'https://bad.test');
    send({type:'CANDIDATE',id:'1',base64:png('a'),mimeType:'image/png',label:73});
    send({type:'CANDIDATE',id:'1',base64:png('a'),mimeType:'image/png'});
    send({type:'DONE'}); assert.equal(await run.promise,1); assert.equal(candidates.length,1); assert.equal(candidates[0].label,73); assert.equal(listeners.size,0);
  } finally { if(prior)globalThis.window=prior; else Reflect.deleteProperty(globalThis,'window'); }
});
test('worker review excludes site-saved hashes but not images the worker captured and site missed', async () => {
  const source=readFileSync(new URL('../../extension/background.js',import.meta.url),'utf8');
  const paths=['https://lh3.googleusercontent.com/saved','https://lh3.googleusercontent.com/lost'];
  const actions:string[]=[];
  const chrome:any={runtime:{onConnect:{addListener(){}},onMessage:{addListener(){}},onStartup:{addListener(){}},onInstalled:{addListener(){}}},alarms:{onAlarm:{addListener(){}}},tabs:{query:async()=>[{id:1}],sendMessage:async(_id:number,msg:any)=>{actions.push(msg.type); return msg.type==='FLOW_DEEP_SNAPSHOT'?{ok:true,urls:paths,labels:{[paths[1]!]:74}}:{ok:true,base64:png(msg.src.endsWith('saved')?'saved':'lost'),mimeType:'image/png'};}}};
  const ctx:any={chrome,console,crypto:globalThis.crypto,TextEncoder,URL,atob,btoa,Blob,setTimeout,clearTimeout}; vm.createContext(ctx); vm.runInContext(source,ctx);
  const hash=async(base64:string)=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(base64))).toString('hex');
  const known=await hash(png('saved')); const lostHash=await hash(png('lost'));
  chrome.storage={local:{get:async()=>({flowJobStates:{old:{hashes:[lostHash],captured:paths}}})}};
  const events:any[]=[]; await vm.runInContext('reviewMissingImages',ctx)('resume-test',[known],(e:any)=>events.push(e));
  const found=events.filter(e=>e.type==='CANDIDATE'); assert.equal(found.length,1); assert.equal(found[0].base64,png('lost')); assert.equal(found[0].label,74);
  assert.ok(!events.some(e=>e.type==='ITEM')); assert.ok(!actions.includes('FLOW_SEND_TEXT')); assert.equal(events.at(-1).type,'DONE');
});

test('candidate review pages through unassigned images without issuing generation requests', async () => {
  const source=readFileSync(new URL('../../extension/background.js',import.meta.url),'utf8');
  const urls=Array.from({length:15},(_,i)=>`https://lh3.googleusercontent.com/image-${i}`);
  const actions:string[]=[];
  const chrome:any={runtime:{onConnect:{addListener(){}},onMessage:{addListener(){}},onStartup:{addListener(){}},onInstalled:{addListener(){}}},alarms:{onAlarm:{addListener(){}}},tabs:{query:async()=>[{id:1}],sendMessage:async(_id:number,msg:any)=>{actions.push(msg.type);return msg.type==='FLOW_DEEP_SNAPSHOT'?{ok:true,urls,labels:{}}:{ok:true,base64:png(msg.src),mimeType:'image/png'};}}};
  const ctx:any={chrome,console,crypto:globalThis.crypto,TextEncoder,URL,atob,btoa,Blob,setTimeout,clearTimeout}; vm.createContext(ctx); vm.runInContext(source,ctx);
  const review=vm.runInContext('reviewMissingImages',ctx); const first:any[]=[], second:any[]=[];
  await review('resume-first',[],(e:any)=>first.push(e),0); await review('resume-next',[],(e:any)=>second.push(e),12);
  assert.equal(first.filter(e=>e.type==='CANDIDATE').length,12); assert.equal(second.filter(e=>e.type==='CANDIDATE').length,3);
  assert.equal(second.find(e=>e.type==='CANDIDATE').base64,png(urls[12]!));
  assert.ok(!actions.includes('FLOW_SEND_TEXT'));
});

test('reuse a saved image only for an explicitly selected missing slot and keep all 73 originals', async () => {
  const { reuseExistingFlowMedia } = await import('../src/lib/flow-missing');
  const { buildFlowResults } = await import('../src/lib/flow-media-results');
  const work = newStudioWork('reuse-images-test', voice, '');
  work.prompts = Array.from({ length: 78 }, (_, i) => ({ id: `1-${i}`, prompt: `scene ${i + 1}`, mode: 'image' as const }));
  work.media = work.prompts.slice(0, 73).map(p => media(p.id));
  const originals = structuredClone(work.media);
  await saveStudioWork(work);
  for (let i = 73; i < 78; i++) work.media = reuseExistingFlowMedia(work, work.id, '1-0', `1-${i}`);
  assert.equal(work.media.length, 78);
  assert.deepEqual(work.media.slice(0, 73), originals);
  assert.equal(work.media[73]?.base64, originals[0]?.base64);
  assert.equal(work.media[77]?.base64, originals[0]?.base64);
  assert.throws(() => reuseExistingFlowMedia(work, work.id, '1-0', '1-1'), /almashtirilmadi/);
  assert.throws(() => reuseExistingFlowMedia(work, work.id, 'bad', '1-0'), /topilmadi/);
  assert.throws(() => reuseExistingFlowMedia(work, 'wrong-project', '1-0', '1-1'), /o‘zgargan/);
  const result = buildFlowResults(work.prompts, new Map(work.media.map(item => [item.id, item])), null);
  assert.equal(result.totalImages, 78);
  assert.equal(result.orderVerified, false);
  assert.equal(result.images[0]?.shots?.[73], result.images[0]?.shots?.[0]);
  await saveStudioWork(work);
  assert.deepEqual((await loadStudioWork(work.id))?.media.slice(0, 73), originals);
  // The completion path converts the media into ordered shots in a single durable write.
  await saveStudioWork({ ...work, image: result, media: [] });
  const completed = await loadStudioWork(work.id);
  assert.equal(completed?.image?.totalImages, 78);
  for (let i = 0; i < 73; i++) assert.equal(completed?.image?.images[0]?.shots?.[i], `data:image/png;base64,${originals[i]!.base64}`);
  assert.equal(completed?.image?.images[0]?.shots?.[77], completed?.image?.images[0]?.shots?.[0]);
});

test('reuse preserves a saved data URL', async () => {
  const { reuseExistingFlowMedia } = await import('../src/lib/flow-missing');
  const { buildFlowResults } = await import('../src/lib/flow-media-results');
  const work = newStudioWork('reuse-data-url', voice, '');
  work.prompts = [{ id: '1-0', prompt: 'a', mode: 'image' }, { id: '1-1', prompt: 'b', mode: 'image' }];
  work.media = [{ ...media('1-0'), base64: 'data:image/png;base64,YQ==' }];
  const reused = reuseExistingFlowMedia(work, work.id, '1-0', '1-1');
  assert.equal(reused[1]?.base64, work.media[0]?.base64);
  assert.equal(buildFlowResults(work.prompts, new Map(reused.map(m => [m.id, m])), null).images[0]?.shots?.[1], work.media[0]?.base64);
});

test('reuse rejects missing, video and unsupported sources and never mutates the input', async () => {
  const { reuseExistingFlowMedia } = await import('../src/lib/flow-missing');
  const work = newStudioWork('reuse-invalid', voice, '');
  work.prompts = [{ id: '1-0', prompt: 'a', mode: 'image' }, { id: '1-1', prompt: 'b', mode: 'image' }];
  work.media = [{ id: '1-0', base64: 'YQ==', mimeType: 'image/png', isVideo: true }];
  assert.throws(() => reuseExistingFlowMedia(work, work.id, '1-0', '1-1'), /topilmadi/);
  work.media[0] = { ...work.media[0]!, isVideo: false, mimeType: 'text/html' };
  assert.throws(() => reuseExistingFlowMedia(work, work.id, '1-0', '1-1'), /topilmadi/);
  assert.equal(work.media.length, 1);
});
