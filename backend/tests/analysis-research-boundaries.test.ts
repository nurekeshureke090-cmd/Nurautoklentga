import test from 'node:test';
import assert from 'node:assert/strict';
import { AIAnalysisSchema } from '../src/modules/ai/ai.types.js';
import { VideoIdeaSchema } from '../src/modules/video-ideas/video-ideas.types.js';
import { ScriptRequestSchema } from '../src/modules/script/script.types.js';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';
import { GeminiClient } from '../src/modules/ai/gemini.client.js';

const niches = ['2D Animation · Illustrated Documentary', 'Entire History', 'War Stories', 'Horror Stories', 'Horror Español', 'Roblox Gaming', 'Alien Dance (Kids)'];
const video = (i:number) => ({videoId:`video${i}`,title:`A sampled story ${i}`,description:'',channelId:`c${Math.floor(i/8)}`,channelTitle:`Channel ${Math.floor(i/8)}`,publishedAt:'2026-01-01T00:00:00.000Z',viewCount:100,likeCount:2,commentCount:1,duration:'PT10M',thumbnail:''});
const research = (niche:string, channelCount=35, videoCount=280) => ({
  niche, language:'en', videoCount, averageViews:100, averageLikes:2, averageComments:1, keywords:[],titlePatterns:[],
  competitors:Array.from({length:channelCount},(_,i)=>({channelId:`c${i}`,channelName:`Channel ${i}`,latestVideos:[],mostViewedVideos:[],uploadFrequency:'unknown',averageViews:100,totalVideos:8})),
  videos:Array.from({length:videoCount},(_,i)=>video(i)), generatedAt:'2026-01-02T00:00:00.000Z',
  sampling:{mode:'date-window' as const,days:30,publishedAfter:'2026-01-01T00:00:00.000Z',publishedBefore:'2026-01-02T00:00:00.000Z',channelCount},
});
const analysis={marketSummary:'Sample',successfulPatterns:[],avoidPatterns:[],contentGaps:[],recommendedDirection:'Review',audienceProfile:'unknown',confidence:0};

test('every niche accepts the sampler maximum at analysis, ideas and script stages',()=>{
  for (const niche of niches) {
    const data=research(niche);
    assert.equal(AIAnalysisSchema.safeParse({research:data}).success,true,niche);
    assert.equal(VideoIdeaSchema.safeParse({research:data,analysis}).success,true,niche);
    assert.equal(ScriptRequestSchema.safeParse({research:data,analysis,idea:{title:'A story'}}).success,true,niche);
  }
  assert.equal(AIAnalysisSchema.safeParse({research:research('Horror Stories',14,53)}).success,true);
  assert.equal(AIAnalysisSchema.safeParse({research:research('Horror Stories',36,280)}).success,false);
  assert.equal(VideoIdeaSchema.safeParse({research:research('Horror Stories',35,281),analysis}).success,false);
  assert.equal(ScriptRequestSchema.safeParse({research:research('Horror Stories',35,281),analysis,idea:{title:'A story'}}).success,false);
});

test('reference metadata, captions, thumbnails and own-channel uploads survive validation',()=>{
  const data=research('2D Animation',3,4);
  const reference={...data,sampling:{...data.sampling,mode:'reference-channels-latest'},videoTranscripts:[{videoId:'v1',title:'Example',language:'en',text:'Caption text'}],visualSamples:[{videoId:'v1',title:'Example',channelTitle:'Channel 1',thumbnail:'https://i.ytimg.com/vi/v1/mqdefault.jpg'}]};
  const parsed=AIAnalysisSchema.parse({research:reference}).research;
  assert.equal(parsed.sampling?.mode,'reference-channels-latest');
  assert.deepEqual(parsed.videoTranscripts,reference.videoTranscripts);
  assert.deepEqual(parsed.visualSamples,reference.visualSamples);
  const channel={...data,source:'channel',channelVideos:[video(0)],competitors:[{channelId:'c',channelName:'Other',uploadFrequency:'unknown',averageViews:100,totalVideos:1}]};
  const own=AIAnalysisSchema.parse({research:channel}).research;
  assert.equal(own.channelVideos?.length,1);
  assert.deepEqual(own.competitors[0].latestVideos,[]);
});

test('authenticated analysis requests from all niches reach the AI service, without discarding sample',async()=>{
  const original=GeminiClient.prototype.generateJSON;
  const oldGuest=process.env.GUEST_MODE, oldFallback=process.env.FREE_TEXT_FALLBACK;
  process.env.GUEST_MODE='true'; delete process.env.FREE_TEXT_FALLBACK;
  const received:string[]=[];
  GeminiClient.prototype.generateJSON=async function (_system:string,user:string) { received.push(user); return analysis as any; };
  const token=generateAccessToken({userId:1,email:'guest@nurauto.local',googleId:'guest-user'});
  const server=createApp().listen(0,'127.0.0.1'); await new Promise<void>(resolve=>server.once('listening',resolve));
  try {
    const address=server.address(); assert.ok(address && typeof address!=='string');
    for(const niche of niches){
      const response=await fetch(`http://127.0.0.1:${address.port}/ai/analyze`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({research:research(niche,14,53)})});
      assert.equal(response.status,200,`${niche}: ${await response.clone().text()}`);
    }
    assert.equal(received.length,niches.length);
    assert.ok(received.every(x=>x.includes('14 channels')));
    assert.ok(received.every(x=>!x.includes('Differences between the two illustrated-history')));
  } finally {
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    GeminiClient.prototype.generateJSON=original;
    if(oldGuest===undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE=oldGuest;
    if(oldFallback===undefined) delete process.env.FREE_TEXT_FALLBACK; else process.env.FREE_TEXT_FALLBACK=oldFallback;
  }
});

test('text-only Experiential analysis does not claim it can see supplied thumbnails',async()=>{
  const { AnalysisService }=await import('../src/modules/ai/analysis.service.js');
  const { ExperientialClient }=await import('../src/modules/ai/experiential.client.js');
  const client=new ExperientialClient({key:'test-key',model:'test-model'});
  let prompt='', imageCount=-1;
  client.generateJSON=async function (_system:string,user:string,options:any) {prompt=user; imageCount=options.images?.length ?? 0; return analysis as any;};
  const data={...research('2D Animation',3,4),sampling:{...research('2D Animation',3,4).sampling,mode:'reference-channels-latest' as const},visualSamples:[{videoId:'v1',title:'Example',channelTitle:'Channel 1',thumbnail:'https://i.ytimg.com/vi/v1/mqdefault.jpg'}]};
  await new AnalysisService(client).analyzeResearch(data);
  assert.equal(imageCount,0);
  assert.match(prompt,/No thumbnail image inputs were available/);
  assert.doesNotMatch(prompt,/Attached thumbnail stills/);
});
