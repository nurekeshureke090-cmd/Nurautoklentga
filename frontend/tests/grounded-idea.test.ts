import test from 'node:test';
import assert from 'node:assert/strict';
import { groundedIdea, lifetimeViewsPerDay, matchingTopicVideos, topicEvidenceMetrics } from '../src/lib/grounded-idea';
import type { ResearchResult, VideoIdeasResponse } from '../src/types';
const video=(title:string,viewCount:number,publishedAt='2026-11-22T00:00:00Z')=>({videoId:title.replace(/[^a-z]/gi,''),title,viewCount,publishedAt,channelId:'c',channelTitle:'C',description:'',likeCount:0,commentCount:0,duration:'PT6M',thumbnail:''});
const research={generatedAt:'2026-12-02T00:00:00Z',videos:[video('Roman Hair Dye Secrets',1_000_000),video('Ancient Egyptian Pyramids',50_000)]} as ResearchResult;
const idea=(title:string,refs:number[])=>({title,hook:'',summary:'',inspiredByVideos:refs}) as any;
const result=(ideas:any[])=>({topIdeas:ideas,ideas}) as VideoIdeasResponse;
test('recommendation needs a valid cited source with a specific shared topic',()=>{
  assert.equal(groundedIdea(result([idea('Why Roman Women Dyed Hair',[1])]),research)?.sources[0]?.title,'Roman Hair Dye Secrets');
  assert.equal(groundedIdea(result([idea('Roman Hair Dye',[99])]),research),null);
  assert.equal(groundedIdea(result([idea('Roman Hair Dye',[])]),research),null);
  assert.equal(groundedIdea(result([idea('Ancient Pyramid Story',[1])]),research),null);
});
test('recommendations choose observed source performance rather than AI score and never claim a real growth rate',()=>{
  const selected=groundedIdea(result([idea('Egyptian Pyramids Today',[2]),idea('Roman Hair Mystery',[1])]),research);
  assert.equal(selected?.idea.title,'Roman Hair Mystery'); assert.equal(lifetimeViewsPerDay(research.videos![0]!,research.generatedAt),100000);
  assert.equal(lifetimeViewsPerDay(video('Future',42,'2027-01-01'),research.generatedAt),null);
  assert.equal(lifetimeViewsPerDay(video('Today',100,'2026-12-01T23:00:00Z'),research.generatedAt),100);
});

test('separate search only counts videos with two specific topic terms',()=>{
  const matches=matchingTopicVideos('Why Roman Women Painted Hair', [video('Roman Hair Dye',460),video('Roman Empire History',500000),video('Women Hair Ancient History',200)]);
  assert.deepEqual(matches.map(v=>v.title),['Roman Hair Dye','Women Hair Ancient History']);
  assert.deepEqual(matchingTopicVideos('Ancient History',matches),[]);
});

test('low-view candidate is not promoted just because two videos exist',()=>{
  const low=[{...video('Roman Hair One',460),channelId:'a'},{...video('Roman Hair Two',200),channelId:'b'}];
  assert.deepEqual(topicEvidenceMetrics(low,[video('Sample A',10000),video('Sample B',20000)]),{median:15000,peak:460,channelCount:2,sufficient:false});
  assert.equal(topicEvidenceMetrics([{...low[0]!,viewCount:20000},low[1]!],[video('Sample',10000)]).sufficient,true);
  assert.equal(topicEvidenceMetrics([{...low[0]!,viewCount:20000},{...low[1]!,channelId:'a'}],[video('Sample',10000)]).sufficient,false);
});

test('AI analysis fallback receives all 50 sample titles, not just eight',async()=>{
  const { generateBrowserAnalysis } = await import('../src/lib/pollinations-analysis');
  const old=globalThis.fetch; let prompt='';
  globalThis.fetch=async(_url,init)=>{prompt=JSON.parse(String(init?.body)).messages[0].content;return Response.json({choices:[{message:{content:JSON.stringify({marketSummary:'Summary',recommendedDirection:'Direction'})}}]});};
  try {
    const videos=Array.from({length:50},(_,i)=>video(`Video unique ${i+1}`,100+i));
    await generateBrowserAnalysis({...research,niche:'History',videos,videoCount:50} as ResearchResult);
    assert.match(prompt,/Number of video titles supplied: 50/); assert.match(prompt,/Video unique 50/);
  } finally {globalThis.fetch=old;}
});
