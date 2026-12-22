import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { aiApi } from '../src/lib/api';
import { saveGateway } from '../src/lib/experiential';
import type { ResearchResult } from '../src/types';
function storage() {
  const data = new Map<string, string>();
  return {getItem:(k:string)=>data.get(k) ?? null, setItem:(k:string,v:string)=>{data.set(k,v);}, removeItem:(k:string)=>{data.delete(k);}};
}
const oldFetch = globalThis.fetch;
afterEach(() => {globalThis.fetch=oldFetch; for(const key of ['window','localStorage','sessionStorage']) Reflect.deleteProperty(globalThis,key);});
test('analysis passes session gateway choice to the backend without placing the key in the body', async () => {
  const local=storage(), session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  saveGateway({enabled:true,key:'test-session-key',model:'gpt-6-luna'});
  globalThis.fetch=async (url,init) => {
    assert.equal(String(url),'/backend/ai/analyze');
    const headers=init?.headers as Record<string,string>;
    assert.equal(headers['X-Nurauto-Provider'],'experiential');
    assert.equal(headers['X-Experiential-Key'],'test-session-key');
    assert.equal(headers['X-Experiential-Model'],'gpt-6-luna');
    assert.doesNotMatch(String(init?.body),/test-session-key/);
    return Response.json({success:true,data:{metrics:{model:'gpt-6-luna'},analysis:{}}});
  };
  const result=await aiApi.analyze({niche:'history'} as ResearchResult);
  assert.equal(result.metrics.model,'gpt-6-luna');
  assert.equal(local.getItem('nurauto_experiential_session'),null);
});

test('script uses the gateway selected in this tab, and a provider error does not silently retry or fall back', async () => {
  const {scriptApi} = await import('../src/lib/api');
  const local=storage(),session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  saveGateway({enabled:true,key:'test-session-key',model:'gpt-6-luna'});
  let calls=0;
  globalThis.fetch=async (url, init) => {
    calls++;
    assert.equal(String(url),'/backend/script/generate');
    const headers=init?.headers as Record<string,string>;
    assert.equal(headers['X-Experiential-Key'],'test-session-key'); assert.equal(headers['X-Experiential-Model'],'gpt-6-luna');
    assert.doesNotMatch(String(init?.body),/test-session-key/);
    return Response.json({success:false,message:'Experiential kalitni qabul qilmadi (HTTP 401).'}, {status:403});
  };
  await assert.rejects(()=>scriptApi.generate({title:'Topic'} as any,{niche:'history'} as any,{} as any,5,'en'),/HTTP 401/);
  assert.equal(calls,1);
});

test('model catalog can be loaded without choosing a model first, but generation requires one', async () => {
  const {scriptApi} = await import('../src/lib/api');
  const local=storage(),session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  saveGateway({enabled:true,key:'test-session-key',model:''});
  let calls=0;
  globalThis.fetch=async (url,init)=>{calls++;assert.equal(String(url),'/backend/ai/experiential/models');assert.equal((init?.headers as Record<string,string>)['X-Experiential-Key'],'test-session-key');return Response.json({success:true,data:{models:['gpt-6-luna']}});};
  assert.deepEqual((await aiApi.experientialModels()).models,['gpt-6-luna']);
  await assert.rejects(()=>scriptApi.generate({title:'Topic'} as any,{niche:'history'} as any,{} as any),/model ID/);
  assert.equal(calls,1);
});

test('analysis browser fallback is used only on explicit anonymous Pollinations failure', async () => {
  const local=storage(),session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  const research={niche:'history',source:'channel',videos:[{title:'Old Rome',viewCount:10}]} as ResearchResult;
  let requests:string[]=[];
  globalThis.fetch=async(url)=>{
    requests.push(String(url));
    if(String(url)==='/backend/ai/analyze') return Response.json({success:false,code:'POLLINATIONS_ANALYSIS_FALLBACK',message:'fail'},{status:503});
    return Response.json({choices:[{message:{content:JSON.stringify({marketSummary:'History',recommendedDirection:'Stories'})}}]});
  };
  const result=await aiApi.analyze(research);assert.match(result.metrics.model,/Pollinations/);assert.deepEqual(requests,['/backend/ai/analyze','https://text.pollinations.ai/openai']);
  requests=[];saveGateway({enabled:true,key:'fake-key',model:'gpt-6-luna'});
  globalThis.fetch=async(url)=>{requests.push(String(url));return Response.json({success:false,message:'HTTP 402'},{status:402});};
  await assert.rejects(()=>aiApi.analyze(research),/HTTP 402/);assert.deepEqual(requests,['/backend/ai/analyze']);
});


test('thumbnail concept forwards the selected gateway without putting the key in its body', async () => {
  const {thumbnailApi} = await import('../src/lib/api');
  const local=storage(), session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  saveGateway({enabled:true,key:'test-session-key',model:'gpt-6-luna'});
  let calls=0;
  globalThis.fetch=async (url,init)=>{ calls++; assert.equal(String(url),'/backend/thumbnail/generate'); const headers=init?.headers as Record<string,string>; assert.equal(headers['X-Nurauto-Provider'],'experiential'); assert.equal(headers['X-Experiential-Model'],'gpt-6-luna'); assert.doesNotMatch(String(init?.body),/test-session-key/); return Response.json({success:false,message:'HTTP 429'},{status:429}); };
  await assert.rejects(()=>thumbnailApi.generate({title:'Topic'} as any,{niche:'history'} as any,{} as any),/429/); assert.equal(calls,1);
});

test('provider and serverless timeouts are reported without a fallback or duplicate request', async () => {
  const local=storage(),session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  let calls=0;
  globalThis.fetch=async()=>{calls++;return Response.json({success:false,code:'AI_PROVIDER_TIMEOUT',message:'AI xizmati vaqtida javob bermadi; xarajat bo‘lishi mumkin.'},{status:504});};
  await assert.rejects(()=>aiApi.analyze({niche:'history'} as ResearchResult),/xarajat/); assert.equal(calls,1);
  calls=0;
  globalThis.fetch=async()=>{calls++;return new Response('FUNCTION_INVOCATION_TIMEOUT',{status:504});};
  await assert.rejects(()=>aiApi.analyze({niche:'history'} as ResearchResult),/xarajat/); assert.equal(calls,1);
});

test('caller cancellation is not misreported as a timeout or used for fallback', async () => {
  const local=storage(),session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  const ctrl=new AbortController(); let calls=0;
  globalThis.fetch=async(_url,init)=>{calls++; ctrl.abort(); assert.equal(init?.signal?.aborted,true); throw new DOMException('cancelled','AbortError');};
  await assert.rejects(()=>aiApi.analyze({niche:'history'} as ResearchResult,ctrl.signal),{name:'AbortError'}); assert.equal(calls,1);
});

test('competitor idea uses authenticated server and selected gateway, with no browser fallback on errors', async () => {
  const {videoIdeasApi} = await import('../src/lib/api');
  const local=storage(), session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  local.setItem('nurauto_access_token','test-access-token');
  saveGateway({enabled:true,key:'test-session-key',model:'gpt-6-luna'});
  let calls=0;
  globalThis.fetch=async (url,init)=>{
    calls++; assert.equal(String(url),'/backend/video-ideas/competitor');
    const headers=init?.headers as Record<string,string>;
    assert.equal(headers.Authorization,'Bearer test-access-token');
    assert.equal(headers['X-Experiential-Key'],'test-session-key');
    assert.equal(headers['X-Experiential-Model'],'gpt-6-luna');
    assert.doesNotMatch(String(init?.body),/test-session-key|test-access-token/);
    return Response.json({success:false,message:'HTTP 429'},{status:429});
  };
  await assert.rejects(()=>videoIdeasApi.competitor({videos:[{title:'London Fire',channel:'Example',views:100,relativeToChannelSampleMedian:null}],analysis:'{}',retry:false}),/429/);
  assert.equal(calls,1);
});
