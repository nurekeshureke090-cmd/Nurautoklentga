import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';
import { GeminiClient } from '../src/modules/ai/gemini.client.js';

test('Horror server AI is authenticated, bounded and uses the disclosed 2D server fallback policy',async()=>{
  const original=GeminiClient.prototype.generate;
  const oldGuest=process.env.GUEST_MODE,oldKey=process.env.GEMINI_API_KEY;
  process.env.GUEST_MODE='true'; process.env.GEMINI_API_KEY='test-key-for-mock-only';
  let calls=0;
  GeminiClient.prototype.generate=async (_system,user,options)=>{calls++;assert.equal(user,'Write a story');assert.equal(options?.allowPollinations,true);return {text:'A story'};};
  const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
  const server=createApp().listen(0,'127.0.0.1'); await new Promise<void>(resolve=>server.once('listening',resolve));
  try {
    const addr=server.address();assert.ok(addr && typeof addr!=='string');
    const url=`http://127.0.0.1:${addr.port}/ai/horror-text`;
    const post=(body:unknown,auth=true)=>fetch(url,{method:'POST',headers:{'content-type':'application/json',...(auth?{authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)});
    assert.equal((await post({prompt:'Write a story',maxTokens:1000},false)).status,401);
    assert.equal((await post({prompt:'x',maxTokens:7001})).status,400);
    const response=await post({prompt:'Write a story',maxTokens:1000});assert.equal(response.status,200);
    assert.equal((await response.json() as any).data.text,'A story'); assert.equal(calls,1);
  } finally {
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    GeminiClient.prototype.generate=original;
    if(oldGuest===undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE=oldGuest;
    if(oldKey===undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY=oldKey;
  }
});

test('Gemini client does not contact Pollinations when explicitly disabled',async()=>{
  const before={ gemini:process.env.GEMINI_API_KEY,groq:process.env.GROQ_API_KEY,keys:process.env.GEMINI_API_KEYS,free:process.env.FREE_AI_URL };
  delete process.env.GEMINI_API_KEY;delete process.env.GROQ_API_KEY;delete process.env.GEMINI_API_KEYS;delete process.env.FREE_AI_URL;
  const fetchOriginal=globalThis.fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error('unexpected network');};
  try {
    const client=new GeminiClient({apiKey:'',model:'test'});
    await assert.rejects(client.generate('system','user',{allowPollinations:false,retryRateLimit:false}),/GEMINI_API_KEY/);
    assert.equal(calls,0);
  } finally {
    globalThis.fetch=fetchOriginal;
    for (const [name,value] of Object.entries({GEMINI_API_KEY:before.gemini,GROQ_API_KEY:before.groq,GEMINI_API_KEYS:before.keys,FREE_AI_URL:before.free})) { if(value===undefined) delete process.env[name]; else process.env[name]=value; }
  }
});

test('explicitly disabled Pollinations is also rejected as the custom free AI URL',async()=>{
  const before={url:process.env.FREE_AI_URL,key:process.env.FREE_AI_KEY,gemini:process.env.GEMINI_API_KEY,groq:process.env.GROQ_API_KEY,keys:process.env.GEMINI_API_KEYS};
  process.env.FREE_AI_URL='https://gen.pollinations.ai/v1'; process.env.FREE_AI_KEY='test-only';
  delete process.env.GEMINI_API_KEY;delete process.env.GROQ_API_KEY;delete process.env.GEMINI_API_KEYS;
  const original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw new Error('unexpected network');};
  try {
    const client=new GeminiClient({apiKey:'',model:'test'});
    await assert.rejects(client.generate('system','user',{allowPollinations:false,retryRateLimit:false}));
    assert.equal(calls,0);
  } finally {
    globalThis.fetch=original;
    for (const [name,value] of Object.entries({FREE_AI_URL:before.url,FREE_AI_KEY:before.key,GEMINI_API_KEY:before.gemini,GROQ_API_KEY:before.groq,GEMINI_API_KEYS:before.keys})) {if(value===undefined) delete process.env[name]; else process.env[name]=value;}
  }
});


test('Horror server permits the 2D Pollinations fallback without configured keys',async()=>{
  const names=['GUEST_MODE','GEMINI_API_KEY','GROQ_API_KEY','GEMINI_API_KEYS','FREE_AI_URL','FREE_TEXT_FALLBACK','POLLINATIONS_API_KEY'] as const;
  const before=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  for(const name of names) delete process.env[name];
  process.env.GUEST_MODE='true';
  const original=globalThis.fetch;
  let providerCalls=0, rateLimited=false;
  globalThis.fetch=async (input,init)=>{
    const url=String(input);
    if (url.startsWith('http://127.0.0.1:')) return original(input,init);
    assert.equal(url,'https://text.pollinations.ai/openai');providerCalls++;
    if(rateLimited) return new Response('private upstream detail',{status:429});
    return new Response(JSON.stringify({choices:[{message:{content:'A fallback story'}}]}),{status:200,headers:{'content-type':'application/json'}});
  };
  const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
  const server=createApp().listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
  try {
    const addr=server.address();assert.ok(addr && typeof addr!=='string');
    const response=await fetch(`http://127.0.0.1:${addr.port}/ai/horror-text`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({prompt:'Write a story',maxTokens:1000})});
    assert.equal(response.status,200);assert.equal((await response.json() as any).data.text,'A fallback story');assert.equal(providerCalls,1);
    rateLimited=true;
    const limited=await fetch(`http://127.0.0.1:${addr.port}/ai/horror-text`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({prompt:'Write a story',maxTokens:1000})});
    assert.equal(limited.status,503);const error=await limited.json() as any;assert.match(error.message,/HTTP 429/);assert.doesNotMatch(error.message,/private upstream detail/);
    process.env.FREE_TEXT_FALLBACK='false';
    const disabled=await fetch(`http://127.0.0.1:${addr.port}/ai/horror-text`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({prompt:'Write a story',maxTokens:1000})});
    assert.equal(disabled.status,503);assert.equal(providerCalls,2);
  } finally {
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    globalThis.fetch=original;
    for(const name of names) {const value=before[name];if(value===undefined)delete process.env[name];else process.env[name]=value;}
  }
});
