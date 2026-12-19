import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';
import { GeminiClient } from '../src/modules/ai/gemini.client.js';

test('AI receives channel-only evidence and is told not to invent competitor findings', async () => {
  const previous = process.env.GUEST_MODE;
  process.env.GUEST_MODE = 'true';
  const oldGenerate = GeminiClient.prototype.generateJSON;
  let prompt = ''; let compact = ''; let retry: unknown;
  GeminiClient.prototype.generateJSON = async <T>(_system: string, user: string, options?: any): Promise<T> => {
    prompt = user; compact = options?.pollinationsPrompt?.userPrompt ?? ''; retry = options?.retryRateLimit;
    return { marketSummary: 'Tarixiy hikoyalar', successfulPatterns: [], avoidPatterns: [], contentGaps: [], recommendedDirection: 'Tarix', audienceProfile: '', confidence: 0.5 } as T;
  };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const jwt = generateAccessToken({ userId: 7, email: 'guest@nurauto.local', googleId: 'guest-user' });
    const research = { niche: 'Kanalimdagi nisha — Vault & Verse', source: 'channel', channelName: 'Vault & Verse', channelId: 'UC1', language: 'auto', videoCount: 1, averageViews: 12, averageLikes: 1, averageComments: 0, keywords: [{ keyword: 'history', count: 1, percentage: 100 }], titlePatterns: [], competitors: [], videos: [{ videoId: 'v1', title: 'Ancient History', viewCount: 12 }], generatedAt: new Date().toISOString() };
    const res = await fetch(`http://127.0.0.1:${address.port}/ai/analyze`, { method: 'POST', headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' }, body: JSON.stringify({ research }) });
    assert.equal(res.status, 200, await res.clone().text());
    assert.match(prompt, /only recent public videos/);
    assert.match(prompt, /Vault & Verse/);
    assert.match(prompt, /Do not claim to have analyzed competitors/);
    assert.match(prompt, /Ancient History/);
    assert.match(compact, /Ancient History/);
    assert.match(compact, /Do not claim competitor/);
    assert.equal(retry, false);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    GeminiClient.prototype.generateJSON = oldGenerate;
    if (previous === undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE = previous;
  }
});

test('analysis marks only anonymous Pollinations failures as eligible for browser fallback', async () => {
  const previous=process.env.GUEST_MODE, oldFree=process.env.FREE_TEXT_FALLBACK;process.env.GUEST_MODE='true'; delete process.env.FREE_TEXT_FALLBACK;
  const original=GeminiClient.prototype.generateJSON;let calls=0;
  GeminiClient.prototype.generateJSON=async()=>{calls++;throw new Error('Bepul matn xizmati 402');};
  const server=createApp().listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
  try {
    const addr=server.address();assert.ok(addr&&typeof addr!=='string');const jwt=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const research={niche:'History',language:'en',videoCount:1,averageViews:1,averageLikes:0,averageComments:0,keywords:[],titlePatterns:[],competitors:[],videos:[{title:'History',viewCount:1}],generatedAt:'2026-01-01'};
    const send=(headers:Record<string,string>={})=>fetch(`http://127.0.0.1:${addr.port}/ai/analyze`,{method:'POST',headers:{authorization:`Bearer ${jwt}`,'content-type':'application/json',...headers},body:JSON.stringify({research})});
    let res=await send();assert.equal(res.status,503);assert.equal(((await res.json()) as any).code,'POLLINATIONS_ANALYSIS_FALLBACK');assert.equal(calls,1);
    res=await send({'x-nurauto-provider':'experiential','x-experiential-key':'fake-key','x-experiential-model':'model-a'});assert.notEqual(((await res.json()) as any).code,'POLLINATIONS_ANALYSIS_FALLBACK');assert.equal(calls,2);
  } finally {GeminiClient.prototype.generateJSON=original;if(previous===undefined)delete process.env.GUEST_MODE;else process.env.GUEST_MODE=previous;if(oldFree===undefined)delete process.env.FREE_TEXT_FALLBACK;else process.env.FREE_TEXT_FALLBACK=oldFree;await new Promise<void>(r=>server.close(()=>r()));}
});

test('malformed Pollinations analysis is identified for safe fallback without another generation', async () => {
  const old=GeminiClient.prototype.generate;let calls=0;
  GeminiClient.prototype.generate=async()=>{calls++;return {provider:'pollinations',text:'not valid JSON'};};
  try {await assert.rejects(new GeminiClient({apiKey:'',model:'test'}).generateJSON('system','user'),/Bepul matn xizmati.*JSON/);assert.equal(calls,1);}
  finally {GeminiClient.prototype.generate=old;}
});

test('market research accepts up to 12 channels without changing the evidence and reports failures safely', async () => {
  const previous=process.env.GUEST_MODE; process.env.GUEST_MODE='true';
  const oldGenerate=GeminiClient.prototype.generateJSON; let received=''; let failure='';
  GeminiClient.prototype.generateJSON=async <T>(_s:string,p:string):Promise<T> => {received=p; if(failure) throw new Error(failure); return {marketSummary:'Sample',successfulPatterns:[],avoidPatterns:[],contentGaps:[],recommendedDirection:'',audienceProfile:'',confidence:0} as T;};
  const server=createApp().listen(0,'127.0.0.1'); await new Promise<void>(r=>server.once('listening',r));
  try {
    const address=server.address();assert.ok(address && typeof address !== 'string');
    const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
    const research={niche:'2D Animation',language:'en',videoCount:1,averageViews:100,averageLikes:0,averageComments:0,keywords:[],titlePatterns:[],competitors:[],videos:[{title:'The Entire History of Japan',viewCount:100,publishedAt:'2026-01-01',channelTitle:'Test'}],generatedAt:'2026-01-01',sampling:{days:30,publishedAfter:'2026-01-01',publishedBefore:'2026-01-31',channelCount:12}};
    const send=()=>fetch(`http://127.0.0.1:${address.port}/ai/analyze`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({research})});
    const success=await send();assert.equal(success.status,200,await success.clone().text());assert.match(received,/12 channels/);assert.match(received,/The Entire History of Japan/);
    research.sampling.channelCount=13;const invalid=await send();assert.equal(invalid.status,400);
    research.sampling.channelCount=12;failure='upstream failure with internal details';const error=await send();assert.equal(error.status,503);const data=await error.text();assert.match(data,/AI tahlili tugamadi/);assert.doesNotMatch(data,/internal details/);
    failure='provider API key invalid secret';const authError=await send();assert.equal(authError.status,503);assert.match(await authError.clone().text(),/AI xizmatiga ruxsat berilmadi/);assert.doesNotMatch(await authError.text(),/secret/);
  } finally {GeminiClient.prototype.generateJSON=oldGenerate;if(previous===undefined)delete process.env.GUEST_MODE;else process.env.GUEST_MODE=previous;await new Promise<void>(r=>server.close(()=>r()));}
});

test('video idea schema accepts the complete 180-video market sample, but rejects more', async () => {
  const {VideoIdeaSchema}=await import('../src/modules/video-ideas/video-ideas.types.js');
  const research={niche:'2D Animation',language:'en',videoCount:180,averageViews:1,videos:Array.from({length:180},(_,i)=>({title:`History ${i}`,viewCount:1})),competitors:[]};
  assert.equal(VideoIdeaSchema.safeParse({research,analysis:{}}).success,true);
  research.videos.push({title:'too many',viewCount:1});assert.equal(VideoIdeaSchema.safeParse({research,analysis:{}}).success,false);
});
