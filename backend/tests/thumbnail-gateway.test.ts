import test from 'node:test';
import assert from 'node:assert/strict';

test('thumbnail concept respects selected gateway and does not silently fall back on error', async () => {
  const { createApp } = await import('../src/app.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  const { GeminiClient } = await import('../src/modules/ai/gemini.client.js');
  const previousGuest = process.env.GUEST_MODE; process.env.GUEST_MODE = 'true';
  const fetchBefore = globalThis.fetch, generateBefore = GeminiClient.prototype.generate;
  let attempts = 0, fallbacks = 0, code = 200;
  GeminiClient.prototype.generate = async () => { fallbacks++; throw new Error('unexpected fallback'); };
  globalThis.fetch = async (url, init) => {
    if (String(url) !== 'https://api.experientiallabs.ai/v1/messages') return fetchBefore(url, init);
    attempts++; assert.equal(new Headers(init?.headers).get('x-api-key'), 'test-key');
    if (code !== 200) return new Response('private details', {status:code});
    return Response.json({content:[{type:'text',text:JSON.stringify({thumbnail:{concept:'History concept',prompt:'A historic scene',visualElements:{},colors:{},textOverlay:{primary:'History'}}})}]});
  };
  const server = createApp().listen(0,'127.0.0.1'); await new Promise<void>(r => server.once('listening',r));
  try {
    const addr=server.address(); assert.ok(addr && typeof addr !== 'string');
    const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const post=()=>fetchBefore(`http://127.0.0.1:${addr.port}/thumbnail/generate`,{method:'POST',headers:{'content-type':'application/json','authorization':`Bearer ${token}`,'x-nurauto-provider':'experiential','x-experiential-key':'test-key','x-experiential-model':'model-a'},body:JSON.stringify({idea:{title:'History'},research:{niche:'history',videos:[],videoCount:0,averageViews:0},analysis:{successfulPatterns:[],contentGaps:[]}})});
    let res=await post(); assert.equal(res.status,200,await res.clone().text()); assert.equal((await res.json() as any).data.thumbnail.prompt,'A historic scene');
    code=429; res=await post(); assert.equal(res.status,429); assert.match((await res.json() as any).message,/429/);
    assert.equal(attempts,2); assert.equal(fallbacks,0);
  } finally {
    globalThis.fetch=fetchBefore; GeminiClient.prototype.generate=generateBefore;
    if (previousGuest === undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE=previousGuest;
    await new Promise<void>(r=>server.close(()=>r()));
  }
});

test('thumbnail identifies free-provider failure, handles incomplete plans and preserves gateway isolation', async () => {
  const { createApp } = await import('../src/app.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  const { GeminiClient, AIProviderTimeout } = await import('../src/modules/ai/gemini.client.js');
  const oldGenerate = GeminiClient.prototype.generateJSON;
  const keys = ['GUEST_MODE', 'FREE_TEXT_FALLBACK', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'FREE_AI_URL'];
  const previous = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  process.env.GUEST_MODE = 'true'; delete process.env.FREE_TEXT_FALLBACK;
  let mode = 'minimal', calls = 0, prompt = '';
  GeminiClient.prototype.generateJSON = async <T>(_system: string, user: string): Promise<T> => {
    calls++; prompt = user;
    if (mode === 'free') throw new Error('Bepul matn xizmati 402: limit');
    if (mode === 'timeout') throw new AIProviderTimeout();
    if (mode === 'invalid') return { thumbnail: { prompt: 'valid prompt' } } as T;
    return { thumbnail: { concept: 'Fossil discovery', prompt: 'A detailed fossil discovery', colors: { primary: 'bad' } } } as T;
  };
  const server=createApp().listen(0,'127.0.0.1'); await new Promise<void>(r=>server.once('listening',r));
  try {
    const addr=server.address(); assert.ok(addr && typeof addr !== 'string');
    const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const post=(headers: Record<string,string>={})=>fetch(`http://127.0.0.1:${addr.port}/thumbnail/generate`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`,...headers},body:JSON.stringify({idea:{title:'The Fossils'},research:{niche:'history',videos:[{title:'Ancient History'}]},analysis:{successfulPatterns:[],contentGaps:[]}})});
    let res=await post(); assert.equal(res.status,200,await res.clone().text());
    const thumbnail=(await res.json() as any).data.thumbnail;
    assert.equal(thumbnail.concept,'Fossil discovery'); assert.equal(thumbnail.colors.primary,'#1a1a2e'); assert.equal(thumbnail.textOverlay.primary,'The Fossils'); assert.match(prompt,/Ancient History.*unknown views/);
    mode='free'; res=await post(); assert.equal(res.status,503); assert.equal((await res.json() as any).code,'POLLINATIONS_THUMBNAIL_FALLBACK');
    res=await post({'x-nurauto-provider':'experiential','x-experiential-key':'fake','x-experiential-model':'model-a'}); assert.notEqual((await res.json() as any).code,'POLLINATIONS_THUMBNAIL_FALLBACK');
    mode='timeout'; res=await post(); assert.equal(res.status,504); assert.equal((await res.json() as any).code,'AI_PROVIDER_TIMEOUT');
    mode='invalid'; res=await post(); assert.equal(res.status,502); assert.match((await res.json() as any).message,/to‘liq konsept/);
    delete process.env.GEMINI_API_KEY; delete process.env.GROQ_API_KEY; delete process.env.FREE_AI_URL;
    process.env.FREE_TEXT_FALLBACK='false'; calls=0; res=await post(); assert.equal(res.status,503); assert.notEqual((await res.json() as any).code,'POLLINATIONS_THUMBNAIL_FALLBACK'); assert.equal(calls,0);
  } finally {
    GeminiClient.prototype.generateJSON=oldGenerate;
    for(const k of keys) if(previous[k]===undefined) delete process.env[k]; else process.env[k]=previous[k];
    await new Promise<void>(r=>server.close(()=>r()));
  }
});
