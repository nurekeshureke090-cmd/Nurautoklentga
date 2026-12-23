import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';
import { GeminiClient } from '../src/modules/ai/gemini.client.js';

test('Horror server AI is authenticated, bounded and never falls back to Pollinations',async()=>{
  const original=GeminiClient.prototype.generate;
  const oldGuest=process.env.GUEST_MODE,oldKey=process.env.GEMINI_API_KEY;
  process.env.GUEST_MODE='true'; process.env.GEMINI_API_KEY='test-key-for-mock-only';
  let calls=0;
  GeminiClient.prototype.generate=async (_system,user,options)=>{calls++;assert.equal(user,'Write a story');assert.equal(options?.allowPollinations,false);return {text:'A story'};};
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
