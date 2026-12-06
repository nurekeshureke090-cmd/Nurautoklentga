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
