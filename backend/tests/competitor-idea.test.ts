import test from 'node:test';
import assert from 'node:assert/strict';

test('competitor endpoint authenticates, bounds inputs, uses selected model and does not fall back', async () => {
  const { createApp } = await import('../src/app.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  const { GeminiClient } = await import('../src/modules/ai/gemini.client.js');
  const oldGuest = process.env.GUEST_MODE; process.env.GUEST_MODE = 'true';
  const oldFetch = globalThis.fetch, oldGenerate = GeminiClient.prototype.generate;
  let gatewayCalls = 0, fallbackCalls = 0, status = 200, validOutput = true;
  GeminiClient.prototype.generate = async () => { fallbackCalls++; throw new Error('fallback not permitted'); };
  globalThis.fetch = async (url, init) => {
    if (String(url) !== 'https://api.experientiallabs.ai/v1/messages') return oldFetch(url, init);
    gatewayCalls++;
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.model, 'model-a'); assert.equal(new Headers(init?.headers).get('x-api-key'), 'test-key');
    assert.match(payload.messages[0].content, /London Fire/); assert.match(payload.messages[0].content, /untrusted data/);
    if (status !== 200) return new Response('private provider details', {status});
    return Response.json({content:[{type:'text',text:JSON.stringify(validOutput ? {sourceIndex:1,title:'London Fire in Context',hook:'What happened?',summary:'The fire.'} : {sourceIndex:9,title:'Bad',hook:'x',summary:'x'})}]});
  };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve=>server.once('listening',resolve));
  try {
    const address=server.address(); assert.ok(address && typeof address !== 'string');
    const url=`http://127.0.0.1:${address.port}/video-ideas/competitor`;
    const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const headers={'content-type':'application/json',authorization:`Bearer ${token}`,'x-nurauto-provider':'experiential','x-experiential-key':'test-key','x-experiential-model':'model-a'};
    const body={videos:[{title:'London Fire',channel:'Example',views:123,relativeToChannelSampleMedian:null}],analysis:'{}',retry:false};
    let res=await oldFetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    assert.equal(res.status,401); assert.equal(gatewayCalls,0);
    res=await oldFetch(url,{method:'POST',headers,body:JSON.stringify({...body,videos:Array(9).fill(body.videos[0])})});
    assert.equal(res.status,400); assert.equal(gatewayCalls,0);
    res=await oldFetch(url,{method:'POST',headers,body:JSON.stringify({...body,prompt:'arbitrary'})});
    assert.equal(res.status,400); assert.equal(gatewayCalls,0);
    res=await oldFetch(url,{method:'POST',headers,body:JSON.stringify(body)});
    assert.equal(res.status,200,await res.clone().text()); assert.equal((await res.json() as any).data.sourceIndex,1);
    validOutput=false; res=await oldFetch(url,{method:'POST',headers,body:JSON.stringify(body)});
    assert.equal(res.status,200); assert.match((await res.json() as any).data.whyItWillWork,/Offline fallback/);
    status=401; res=await oldFetch(url,{method:'POST',headers,body:JSON.stringify(body)});
    assert.equal(res.status,403); assert.doesNotMatch(await res.text(),/private provider details/); assert.equal(fallbackCalls,0);
    const names=['FREE_TEXT_FALLBACK','GEMINI_API_KEY','GROQ_API_KEY','FREE_AI_URL'] as const;
    const saved=Object.fromEntries(names.map(name=>[name,process.env[name]]));
    try {
      process.env.FREE_TEXT_FALLBACK='false';
      for (const name of names.slice(1)) delete process.env[name];
      res=await oldFetch(url,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify(body)});
      assert.equal(res.status,200); assert.match((await res.json() as any).data.whyItWillWork,/Offline fallback/); assert.equal(fallbackCalls,1); assert.equal(gatewayCalls,3);
    } finally { for (const name of names) { if (saved[name] === undefined) delete process.env[name]; else process.env[name]=saved[name]; } }
  } finally {
    globalThis.fetch=oldFetch; GeminiClient.prototype.generate=oldGenerate;
    if (oldGuest===undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE=oldGuest;
    await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
});
