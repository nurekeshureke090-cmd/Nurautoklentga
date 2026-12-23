import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { isLikelyIllustratedHorror } from '../src/lib/horror-format.mjs';
import { createYouTubeMarketingServer, NICHES } from '../src/server/youtube-marketing/server.mjs';
import { isRelevantVideo } from '../src/server/youtube-marketing/relevance.mjs';

const candidate = (title, channelTitle='Horror Shorts Party') => ({title,channelTitle});
test('horror 2D filter uses explicit format cues and rejects known incompatible formats', () => {
  for (const sample of [candidate('3 TRUE HORROR STORIES ANIMATED'), candidate('A Ghost at the Station', 'Scary Animation Studio'), candidate('Historias de terror animadas')]) assert.equal(isLikelyIllustratedHorror(sample),true, sample.title);
  for (const sample of [candidate('A Ghost Entered Their Village at Midnight'),candidate('Haunted Bus Real Life Horror Story'),candidate('Serbian Dancing Lady Horror POV'),candidate('Scary Horror Cartoon Roblox'),candidate('3D Animated Horror'),candidate('Live Action Horror Animation'),candidate('Minecraft Horror Cartoon'),candidate('Ghost Footage Animated', 'Roblox Gaming')]) assert.equal(isLikelyIllustratedHorror(sample),false,sample.title);
  assert.equal(isRelevantVideo(candidate('Scary Animated Horror Story'),NICHES.horror),true);
  assert.equal(isRelevantVideo(candidate('Scary Horror Story'),NICHES.horror),false);
  assert.equal(isRelevantVideo(candidate('Scary Horror Story'),{...NICHES.horror,animatedHorrorOnly:false}),true);
  assert.equal(isRelevantVideo(candidate('Historias de terror animadas'),NICHES.horror_espanol),true);
});

async function connect(auth) {
  const server=createYouTubeMarketingServer(auth), client=new Client({name:'test',version:'1.0.0'});
  const [a,b]=InMemoryTransport.createLinkedPair(); await server.connect(b); await client.connect(a);
  return {client,close:async()=>{await client.close();await server.close();}};
}

test('only filtered horror videos enter progress, channel statistics, and AI research sample', async () => {
  const date=new Date(Date.now()-86400000).toISOString();
  const channel='UC'+ 'x'.repeat(22);
  const all=[
    {id:'AAAAAAAAAAA',title:'3 Scary Horror Stories Animated',channelTitle:'Horror Shorts Party',views:100},
    {id:'BBBBBBBBBBB',title:'Haunted Bus Real Life Horror Story',channelTitle:'Horror Shorts Party',views:90000},
    {id:'CCCCCCCCCCC',title:'Roblox Scary Horror Cartoon',channelTitle:'Horror Shorts Party',views:50000},
    {id:'DDDDDDDDDDD',title:'Ghost Found Footage Animated',channelTitle:'Horror Shorts Party',views:40000},
  ].map(v=>({...v,channelId:channel,publishedAt:date}));
  const snippet=v=>({title:v.title,channelId:v.channelId,channelTitle:v.channelTitle,publishedAt:date,thumbnails:{medium:{url:'https://i.ytimg.com/vi/a/mqdefault.jpg'}}});
  const auth={request:async ({url})=>{
    const path=new URL(String(url)).pathname;
    if(path.endsWith('/search')) return {data:{items:all.map(v=>({id:{videoId:v.id},snippet:snippet(v)}))}};
    if(path.endsWith('/channels')) return {data:{items:[{id:channel,snippet:{title:'Horror Shorts Party'}}]}};
    if(path.endsWith('/playlistItems')) return {data:{items:all.map(v=>({contentDetails:{videoId:v.id,videoPublishedAt:date},snippet:snippet(v)}))}};
    if(path.endsWith('/videos')) return {data:{items:all.map(v=>({id:v.id,snippet:snippet(v),statistics:{viewCount:String(v.views)},contentDetails:{duration:'PT10M'}}))}};
    throw new Error(`Unexpected path ${path}`);
  }};
  const connection=await connect(auth); const seen=[];
  try {
    const response=await connection.client.callTool({name:'research_competitor_channels',arguments:{niche:'horror',days:7,duration:'medium'}},undefined,{onprogress:p=>seen.push(JSON.parse(p.message))});
    assert.equal(response.isError,undefined,response.content?.[0]?.text);
    const result=JSON.parse(response.content[0].text);
    assert.deepEqual(result.research.videos.map(v=>v.videoId),['AAAAAAAAAAA']);
    assert.equal(result.research.videoCount,1); assert.equal(result.research.averageViews,100);
    assert.equal(result.averageChannelViews,100); assert.deepEqual(result.channels[0].videos.map(v=>v.videoId),['AAAAAAAAAAA']);
    assert.ok(seen.length); assert.deepEqual(seen.flatMap(v=>v.videos.map(x=>x.videoId)),['AAAAAAAAAAA']);
  } finally {await connection.close();}
});

test('empty filtered sample is a clear error, not an unfiltered fallback', async () => {
  const auth={request:async ({url})=>{
    if(new URL(String(url)).pathname.endsWith('/search')) return {data:{items:[{id:{videoId:'AAAAAAAAAAA'},snippet:{title:'Haunted Bus Horror Story',channelId:'UC'+ 'x'.repeat(22),channelTitle:'Horror channel'}}]}};
    throw new Error('Unexpected endpoint');
  }};
  const connection=await connect(auth);
  try {
    const response=await connection.client.callTool({name:'research_competitor_channels',arguments:{niche:'horror',days:7,duration:'medium'}});
    assert.equal(response.isError,true); assert.match(response.content[0].text,/topilmadi/);
  } finally {await connection.close();}
});
