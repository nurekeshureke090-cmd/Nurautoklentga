import test from 'node:test';
import assert from 'node:assert/strict';
import { ExperientialClient, GatewayError, listExperientialModels } from '../src/modules/ai/experiential.client.js';

test('gateway uses request-scoped keys, fixed endpoint and Anthropic protocol without fallback', async () => {
  const old = globalThis.fetch;
  const seen: Array<{ url: string; headers: Headers; model: string }> = [];
  globalThis.fetch = async (url, init) => {
    const payload = JSON.parse(String(init?.body));
    seen.push({ url: String(url), headers: new Headers(init?.headers), model: payload.model });
    return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ value: payload.model }) }], usage: { input_tokens: 3, output_tokens: 5 } }), { status: 200 });
  };
  try {
    const a = new ExperientialClient({ key: 'test-key-a', model: 'model-a' });
    const b = new ExperientialClient({ key: 'test-key-b', model: 'model-b' });
    const [one, two] = await Promise.all([a.generateJSON<{value: string}>('system', 'user'), b.generateJSON<{value: string}>('system', 'user')]);
    assert.equal(one.value, 'model-a'); assert.equal(two.value, 'model-b');
    assert.equal(one._usage?.totalTokens, 8);
    assert.deepEqual(seen.map(x => [x.url, x.model, x.headers.get('x-api-key')]), [
      ['https://api.experientiallabs.ai/v1/messages', 'model-a', 'test-key-a'],
      ['https://api.experientiallabs.ai/v1/messages', 'model-b', 'test-key-b'],
    ]);
    assert.equal(seen[0].headers.get('anthropic-version'), '2023-06-01');
    globalThis.fetch = async () => new Response('private provider error details', { status: 401 });
    await assert.rejects(() => a.generate('s', 'u'), (error: unknown) => error instanceof GatewayError && error.status === 403 && !error.message.includes('private'));
    globalThis.fetch = async () => new Response(JSON.stringify({content: [{type: 'text', text: 'partial'}], stop_reason: 'max_tokens'}));
    await assert.rejects(() => a.generate('s', 'u'), /to‘liq emas/);
  } finally { globalThis.fetch = old; }
});

test('catalog uses bearer auth and validates model identifiers', async () => {
  const old = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), 'https://api.experientiallabs.ai/v1/models');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-key');
    return new Response(JSON.stringify({ data: [{id:'gpt-6-luna'}, {id:'vendor/model'}, {id:'bad model'}, {id:'vendor/model'}] }));
  };
  try { assert.deepEqual(await listExperientialModels('test-key'), ['gpt-6-luna', 'vendor/model']); }
  finally { globalThis.fetch = old; }
});

test('authenticated metadata route uses selected provider and never exposes provider error details', async () => {
  const { createApp } = await import('../src/app.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  const oldGuest = process.env.GUEST_MODE; process.env.GUEST_MODE = 'true';
  const oldFetch = globalThis.fetch;
  let providerRequests = 0;
  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://api.experientiallabs.ai/v1/messages') {
      providerRequests++;
      assert.equal(new Headers(init?.headers).get('x-api-key'), 'test-integration-key');
      return new Response(JSON.stringify({content:[{type:'text',text:JSON.stringify({title:'Generated',description:'From script',tags:['history']})}]}), {status:200});
    }
    return oldFetch(url, init);
  };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  try {
    const addr = server.address(); assert.ok(addr && typeof addr !== 'string');
    const token = generateAccessToken({ userId: 1, email: 'guest@nurauto.local', googleId: 'guest-user' });
    const url = `http://127.0.0.1:${addr.port}/ai/experiential/upload-metadata`;
    const headers = {'content-type':'application/json','authorization':`Bearer ${token}`, 'x-nurauto-provider':'experiential','x-experiential-key':'test-integration-key','x-experiential-model':'model-a'};
    let res = await oldFetch(url, {method:'POST',headers,body:JSON.stringify({title:'Input',script:'Evidence'})});
    assert.equal(res.status, 200, await res.clone().text());
    assert.equal((await res.json() as any).data.description, 'From script'); assert.equal(providerRequests, 1);
    res = await oldFetch(url, {method:'POST',headers:{'content-type':'application/json'},body:'{}'});
    assert.equal(res.status,401); assert.equal(providerRequests, 1);
    res = await oldFetch(url, {method:'POST',headers:{...headers, 'x-experiential-model':'bad model'},body:JSON.stringify({title:'Input',script:'Evidence'})});
    assert.equal(res.status,400); assert.equal(providerRequests, 1);
  } finally {
    globalThis.fetch = oldFetch; if (oldGuest === undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE = oldGuest;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('analysis uses the explicitly selected gateway model without silently falling back on failure', async () => {
  const { createApp } = await import('../src/app.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  const { GeminiClient } = await import('../src/modules/ai/gemini.client.js');
  const oldGuest = process.env.GUEST_MODE; process.env.GUEST_MODE = 'true';
  const oldFetch = globalThis.fetch;
  const oldGenerate = GeminiClient.prototype.generate;
  let fallbackCalls = 0, gatewayCalls = 0, status = 200;
  GeminiClient.prototype.generate = async () => { fallbackCalls++; throw new Error('Unexpected fallback'); };
  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://api.experientiallabs.ai/v1/messages') {
      gatewayCalls++;
      assert.equal(new Headers(init?.headers).get('x-api-key'), 'safe-test-key');
      assert.equal(JSON.parse(String(init?.body)).model, 'gpt-6-luna');
      if (status !== 200) return new Response('private server message', { status });
      const result = {marketSummary:'test',successfulPatterns:[],avoidPatterns:[],contentGaps:[],recommendedDirection:'history',audienceProfile:'',confidence:0.5};
      return Response.json({content:[{type:'text',text:JSON.stringify(result)}], usage:{input_tokens:3,output_tokens:4}});
    }
    return oldFetch(url, init);
  };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  try {
    const addr = server.address(); assert.ok(addr && typeof addr !== 'string');
    const token = generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const research = {niche:'history',language:'en',videoCount:1,averageViews:1,averageLikes:0,averageComments:0,keywords:[],titlePatterns:[],competitors:[],videos:[],generatedAt:'2026-01-01'};
    const post = () => oldFetch(`http://127.0.0.1:${addr.port}/ai/analyze`, {method:'POST',headers:{'content-type':'application/json','authorization':`Bearer ${token}`,'x-nurauto-provider':'experiential','x-experiential-key':'safe-test-key','x-experiential-model':'gpt-6-luna'},body:JSON.stringify({research})});
    let res = await post(); assert.equal(res.status, 200, await res.clone().text());
    let data = await res.json() as any; assert.equal(data.data.metrics.model,'gpt-6-luna'); assert.equal(data.data.metrics.totalTokens,7);
    status = 429; res = await post(); assert.equal(res.status,429); data=await res.json(); assert.match(data.message,/HTTP 429/); assert.doesNotMatch(data.message,/private/);
    status = 402; res = await post(); assert.equal(res.status,402); data=await res.json(); assert.match(data.message,/HTTP 402/);
    assert.equal(gatewayCalls,3); assert.equal(fallbackCalls,0);
  } finally {
    globalThis.fetch=oldFetch; GeminiClient.prototype.generate=oldGenerate;
    if (oldGuest === undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE=oldGuest;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('model-list authentication failures distinguish gateway 401 from gateway 403 without leaking secrets', async () => {
  const { createApp } = await import('../src/app.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  const guest = process.env.GUEST_MODE; process.env.GUEST_MODE = 'true';
  const oldFetch = globalThis.fetch; let upstream = 401;
  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://api.experientiallabs.ai/v1/models') {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer key-for-test');
      return new Response('secret gateway output', {status:upstream});
    }
    return oldFetch(url, init);
  };
  const server=createApp().listen(0,'127.0.0.1'); await new Promise<void>(resolve=>server.once('listening',resolve));
  try {
    const addr=server.address(); assert.ok(addr && typeof addr !== 'string');
    const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const get=()=>oldFetch(`http://127.0.0.1:${addr.port}/ai/experiential/models`,{headers:{authorization:`Bearer ${token}`,'x-nurauto-provider':'experiential','x-experiential-key':'key-for-test','x-experiential-model':'gpt-6-luna'}});
    let res=await get(); assert.equal(res.status,403); let result=await res.json() as any;
    assert.match(result.message,/HTTP 401/);assert.doesNotMatch(result.message,/secret|key-for-test/);
    upstream=403; res=await get(); assert.equal(res.status,403); result=await res.json() as any;
    assert.match(result.message,/HTTP 403/);assert.match(result.message,/ro‘yxatiga/);
  } finally {globalThis.fetch=oldFetch; if(guest===undefined)delete process.env.GUEST_MODE;else process.env.GUEST_MODE=guest;await new Promise<void>(r=>server.close(()=>r()));}
});

test('studio script generation uses the selected Experiential key and model, reports errors without retry or fallback', async () => {
  const { createApp } = await import('../src/app.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  const { GeminiClient } = await import('../src/modules/ai/gemini.client.js');
  const oldGuest = process.env.GUEST_MODE; process.env.GUEST_MODE = 'true';
  const oldFetch = globalThis.fetch, oldGenerate = GeminiClient.prototype.generate;
  let calls = 0, fallback = 0, status = 200;
  GeminiClient.prototype.generate = async () => { fallback++; throw new Error('Unexpected fallback'); };
  globalThis.fetch = async (url, init) => {
    if (String(url) !== 'https://api.experientiallabs.ai/v1/messages') return oldFetch(url, init);
    calls++;
    assert.equal(new Headers(init?.headers).get('x-api-key'), 'xpl_fake-key-for-test');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, 'gpt-6-luna'); assert.match(body.messages[0].content, /TEST SUBJECT/);
    if (status !== 200) return new Response('confidential response', { status });
    return Response.json({ content: [{type:'text',text:JSON.stringify({script:{title:'TEST SUBJECT',hook:'Hook',structure:[{type:'intro',audio:'The story begins here with an event worth understanding.',visual:'A historical illustration'}]}})}] });
  };
  const server = createApp().listen(0, '127.0.0.1'); await new Promise<void>(r=>server.once('listening',r));
  try {
    const addr = server.address(); assert.ok(addr && typeof addr !== 'string');
    const token = generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const request = () => oldFetch(`http://127.0.0.1:${addr.port}/script/generate`, {method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`,'x-nurauto-provider':'experiential','x-experiential-key':'xpl_fake-key-for-test','x-experiential-model':'gpt-6-luna'},body:JSON.stringify({idea:{title:'TEST SUBJECT'},research:{niche:'history',language:'en',videoCount:1,averageViews:12,videos:[{title:'history',viewCount:12}],competitors:[]},analysis:{successfulPatterns:[],contentGaps:[]},durationMinutes:5,language:'en'})});
    let response = await request(); assert.equal(response.status,200,await response.clone().text());
    let data = await response.json() as any; assert.equal(data.data.script.title,'TEST SUBJECT'); assert.match(data.data.script.structure[0].audio,/story begins/); assert.equal(calls,1);
    status=401; response=await request(); data=await response.json() as any;
    assert.equal(response.status,403); assert.match(data.message,/HTTP 401/); assert.doesNotMatch(data.message,/xpl_fake|confidential/); assert.equal(data.code,undefined); assert.equal(calls,2); assert.equal(fallback,0);
  } finally { globalThis.fetch=oldFetch;GeminiClient.prototype.generate=oldGenerate;if(oldGuest===undefined)delete process.env.GUEST_MODE;else process.env.GUEST_MODE=oldGuest;await new Promise<void>(r=>server.close(()=>r())); }
});

test('model list requires a key, but not a model selection', async () => {
  const {createApp}=await import('../src/app.js');
  const {generateAccessToken}=await import('../src/modules/auth/jwt.js');
  const oldGuest=process.env.GUEST_MODE;process.env.GUEST_MODE='true'; const oldFetch=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async(url,init)=>{if(String(url)==='https://api.experientiallabs.ai/v1/models'){calls++;assert.equal(new Headers(init?.headers).get('authorization'),'Bearer fake-key');return Response.json({data:[{id:'gpt-6-luna'}]});}return oldFetch(url,init);};
  const server=createApp().listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
  try {
    const addr=server.address();assert.ok(addr&&typeof addr!=='string');const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const res=await oldFetch(`http://127.0.0.1:${addr.port}/ai/experiential/models`,{headers:{authorization:`Bearer ${token}`,'x-nurauto-provider':'experiential','x-experiential-key':'fake-key'}});
    assert.equal(res.status,200);assert.deepEqual(((await res.json()) as any).data.models,['gpt-6-luna']);assert.equal(calls,1);
  } finally {globalThis.fetch=oldFetch;if(oldGuest===undefined)delete process.env.GUEST_MODE;else process.env.GUEST_MODE=oldGuest;await new Promise<void>(r=>server.close(()=>r()));}
});

test('gateway timeout warns about ambiguous charges without retrying', async () => {
  const old=globalThis.fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;throw new DOMException('Timed out','TimeoutError');};
  try {
    const client=new ExperientialClient({key:'fake-key',model:'test'});
    await assert.rejects(()=>client.generate('system','user'), (error:unknown)=>error instanceof GatewayError && /xarajat/.test(error.message));
    assert.equal(calls,1);
  } finally {globalThis.fetch=old;}
});
