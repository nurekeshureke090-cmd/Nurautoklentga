import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createYouTubeMarketingServer } from '../src/server/youtube-marketing/server.mjs';

async function connected(auth) {
  const server = createYouTubeMarketingServer(auth);
  const client = new Client({ name: 'test', version: '1.0.0' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st); await client.connect(ct);
  return {client, close: async () => { await client.close(); await server.close(); }};
}
function mockAuth(id) {
  return { request: async ({url}) => {
    if (String(url).includes('youtubeanalytics.googleapis.com')) return { data: { columnHeaders: [{name:'views'}], rows: [[id]] } };
    if (String(url).includes('/channels')) return { data: { items: [{id, snippet: {title: `Channel ${id}`}, statistics: {viewCount:'99', videoCount:'1'}}] } };
    if (String(url).includes('/search')) return { data: {items: [{id: {videoId: 'vid'}}]} };
    if (String(url).includes('/videos')) return { data: {items: [{id:'vid', snippet: {title:`Video ${id}`}, contentDetails:{duration:'PT1M'}, statistics:{viewCount:'2'}, status:{privacyStatus:'public'}}]} };
    throw new Error('unexpected url');
  }};
}
test('actual MCP protocol uses isolated auth instances and never enables write tools', async () => {
  const a = await connected(mockAuth('A')); const b = await connected(mockAuth('B'));
  try {
    const tools = (await a.client.listTools()).tools.map(x => x.name);
    assert.equal(tools.length, 11);
    for (const unsafe of ['update_video_seo', 'post_video_comment', 'set_video_thumbnail', 'upload_video']) assert.ok(!tools.includes(unsafe));
    const [ra, rb] = await Promise.all([a.client.callTool({name:'get_channel_overview', arguments:{}}), b.client.callTool({name:'get_channel_overview', arguments:{}})]);
    assert.equal(JSON.parse(ra.content[0].text).id, 'A'); assert.equal(JSON.parse(rb.content[0].text).id, 'B');
    const invalid = await a.client.callTool({name:'update_video_seo', arguments:{video_id:'x', title:'x'}}); assert.equal(invalid.isError, true);
    const invalidArgs = await a.client.callTool({name:'get_all_videos', arguments:{maxResults:999}}); assert.equal(invalidArgs.isError, true);
    const analytics = await b.client.callTool({name:'get_top_videos_analytics', arguments:{}});
    assert.deepEqual(JSON.parse(analytics.content[0].text).rows, [['B']]);
    const combo = await a.client.callTool({name:'analyze_and_suggest_topics', arguments:{}});
    assert.equal(JSON.parse(combo.content[0].text).top_videos_by_views[0].title, 'Video A');
  } finally { await Promise.all([a.close(), b.close()]); }
});
test('Google failures do not leak raw errors or tokens to the caller', async () => {
  const x = await connected({request: async () => { throw Object.assign(new Error('secret token should not leak'), {code:401}); }});
  try { const result = await x.client.callTool({name:'get_channel_overview', arguments:{}}); assert.equal(result.isError, true); assert.doesNotMatch(result.content[0].text, /secret token/); }
  finally { await x.close(); }
});


test('niche research uses selected niche via MCP and returns actual public video evidence', async () => {
  const queries = [];
  const auth = {request: async ({url, params}) => {
    if (String(url).includes('/search')) { queries.push(params.q); return {data:{items:[{id:{videoId:'v1'},snippet:{title:'Ancient history discovery',channelId:'channel',channelTitle:'Channel'}}]}}; }
    if (String(url).includes('/videos')) return {data:{items:[{id:'v1',snippet:{title:'Ancient history discovery',channelId:'channel',channelTitle:'Channel',publishedAt:'2025-01-01'},statistics:{viewCount:'125',likeCount:'5',commentCount:'2'},contentDetails:{duration:'PT5M'}}]}};
    throw new Error('unexpected API');
  }};
  const x = await connected(auth);
  try {
    const result = await x.client.callTool({name:'search_niche_videos', arguments:{niche:'history'}});
    assert.equal(result.isError, undefined); const data = JSON.parse(result.content[0].text);
    assert.deepEqual(queries, ['hidden history','history documentary']);
    assert.equal(data.niche,'Uncover History'); assert.equal(data.videoCount,1); assert.equal(data.videos[0].viewCount,125); assert.equal(data.videos[0].channelTitle,'Channel');
    queries.length = 0;
    const vault = await x.client.callTool({name:'search_niche_videos', arguments:{niche:'vault_verse'}});
    assert.equal(vault.isError, undefined); assert.equal(JSON.parse(vault.content[0].text).niche, '2D Animation');
    assert.deepEqual(queries, ['animated history of countries','history of civilizations animated']);
    const bad = await x.client.callTool({name:'search_niche_videos', arguments:{niche:'__proto__'}}); assert.equal(bad.isError,true);
    const wrong = await x.client.callTool({name:'search_niche_videos', arguments:{niche:'horror', extra:'x'}}); assert.equal(wrong.isError,true);
  } finally { await x.close(); }
});

test('competitor sampling is bounded, dated, uses cheap uploads lists and averages public lifetime views', async () => {
  const calls=[]; const published=new Date(Date.now()-86400000).toISOString(); const old=new Date(Date.now()-400*86400000).toISOString();
  const auth={request:async ({url,params})=>{
    calls.push({url:String(url),params});
    if(String(url).includes('/search')) return {data:{items:Array.from({length:12},(_,i)=>({id:{videoId:`d${i}`},snippet:{channelId:`UC${String(i).padStart(22,'x')}`,title:`History documentary ${i}`}}))}};
    if(String(url).includes('/playlistItems')) { const ch=`UC${params.playlistId.slice(2)}`; return {data:{items:[0,1,2].map(i=>({snippet:{title:i===2?'Car review':`History of ${ch}-${i}`,channelTitle:'Channel'},contentDetails:{videoId:`${ch}-v${i}`,videoPublishedAt:i===1?published:published}})).concat([{snippet:{title:'History old'},contentDetails:{videoId:`${ch}-old`,videoPublishedAt:old}}])}}; }
    if(String(url).includes('/channels')) return {data:{items:(Array.isArray(params.id)?params.id:params.id.split(',')).map(id=>({id,snippet:{title:`Channel ${id}`}}))}};
    if(String(url).includes('/videos')) return {data:{items:(Array.isArray(params.id)?params.id:params.id.split(',')).map(id=>({id,snippet:{title:`History of ${id}`,channelId:id.split('-')[0],channelTitle:'Channel',publishedAt:published},statistics:{viewCount:String(id.endsWith('v0')?100:300),likeCount:'5',commentCount:'2'},contentDetails:{duration:'PT8M'}}))}};
    throw new Error('unexpected URL');
  }};
  const x=await connected(auth);
  try {
    const result=await x.client.callTool({name:'research_competitor_channels',arguments:{niche:'history',days:30}});
    assert.equal(result.isError,undefined, result.content[0].text);
    const data=JSON.parse(result.content[0].text);
    assert.equal(data.channels.length,10); assert.equal(data.research.videoCount,20); assert.equal(data.averageChannelViews,200); assert.equal(data.research.averageViews,200);
    assert.equal(data.research.competitors[0].mostViewedVideos.length,2);
    const searches=calls.filter(c=>c.url.includes('/search')); assert.equal(searches.length,2);
    for(const c of searches) { assert.equal(c.params.publishedAfter,data.publishedAfter); assert.equal(c.params.order,'viewCount'); assert.equal(c.params.safeSearch,'strict'); }
    const lists=calls.filter(c=>c.url.includes('/playlistItems')); assert.equal(lists.length,10); assert.ok(lists.every(c=>/^UU/.test(c.params.playlistId)));
    const pages=calls.filter(c=>c.url.includes('/videos')); assert.equal(pages.length,1);
    const filtered=await x.client.callTool({name:'research_competitor_channels',arguments:{niche:'history',days:30,duration:'long'}});
    assert.equal(filtered.isError,true); // all fixtures are 8 minutes, so long filter leaves nothing
    const invalidDuration=await x.client.callTool({name:'research_competitor_channels',arguments:{niche:'history',days:30,duration:'short'}}); assert.equal(invalidDuration.isError,true);
    const invalid=await x.client.callTool({name:'research_competitor_channels',arguments:{niche:'history',days:400}}); assert.equal(invalid.isError,true);
    const unknown=await x.client.callTool({name:'research_competitor_channels',arguments:{niche:'__proto__',days:30}}); assert.equal(unknown.isError,true);
  } finally {await x.close();}
});

test('niche research drops off-language clickbait and off-topic videos', async () => {
  const items=[
    ['ok','The Entire History of Rome | Documentary'],
    ['urdu','Egypt Village Life _ Full Documentary & History in Urdu/Hindi'],
    ['script','مصر کے گاؤں کی سیر history'],
    ['car','HONDA CIVIC SINCE 1972'],
  ];
  const auth={request:async ({url,params})=>{
    if(String(url).includes('/search')) { assert.equal(params.safeSearch,'strict'); assert.equal(params.videoDuration,'long'); return {data:{items:items.map(([id,title])=>({id:{videoId:id},snippet:{title,channelId:'c',channelTitle:'C'}}))}}; }
    if(String(url).includes('/videos')) { const ids=Array.isArray(params.id)?params.id:String(params.id).split(','); assert.deepEqual(ids,['ok']); return {data:{items:[{id:'ok',snippet:{title:items[0][1],channelId:'c',channelTitle:'C',publishedAt:'2025-01-01'},statistics:{viewCount:'900000'},contentDetails:{duration:'PT1H'}}]}}; }
    throw new Error('unexpected');
  }};
  const x=await connected(auth);
  try {
    const result=await x.client.callTool({name:'search_niche_videos',arguments:{niche:'entire_history'}});
    assert.equal(result.isError,undefined,result.content[0].text); const data=JSON.parse(result.content[0].text);
    assert.deepEqual(data.videos.map(v=>v.videoId),['ok']);
  } finally {await x.close();}
});

test('topic validation performs a separate dated search with the selected duration', async () => {
  const calls=[]; const published=new Date(Date.now()-86400000).toISOString();
  const x=await connected({request:async ({url,params})=>{
    calls.push({url:String(url),params});
    if(String(url).includes('/search')) return {data:{items:[{id:{videoId:'one'}},{id:{videoId:'two'}}]}};
    if(String(url).includes('/videos')) return {data:{items:[{id:'one',snippet:{title:'Roman Hair Dye',channelId:'c1',channelTitle:'Channel 1',publishedAt:published},statistics:{viewCount:'460'}},{id:'two',snippet:{title:'Roman Hair History',channelId:'c2',channelTitle:'Channel 2',publishedAt:published},statistics:{viewCount:'200'}}]}};
    throw new Error('unexpected');
  }});
  try {
    const result=await x.client.callTool({name:'validate_topic_videos',arguments:{query:'Roman Hair Dye',days:14,duration:'medium'}});
    assert.equal(result.isError,undefined); const data=JSON.parse(result.content[0].text); assert.equal(data.videos.length,2); assert.equal(data.videos[0].viewCount,460);
    assert.equal(calls[0].params.q,'Roman Hair Dye'); assert.equal(calls[0].params.videoDuration,'medium'); assert.equal(calls[0].params.maxResults,25); assert.ok(calls[0].params.publishedAfter);
    const bad=await x.client.callTool({name:'validate_topic_videos',arguments:{query:'x',days:14,duration:'medium'}}); assert.equal(bad.isError,true);
  } finally {await x.close();}
});


test('retention checks ownership before querying private Analytics and validates video ID', async () => {
  const calls=[]; let owner='channel-1';
  const auth={request: async ({url,params})=>{
    const u=String(url); calls.push({u,params});
    if(u.includes('/channels')) return {data:{items:[{id:'channel-1'}]}};
    if(u.includes('/videos')) return {data:{items:[{id:'abcdef12345',snippet:{channelId:owner,title:'Own video',publishedAt:'2025-01-02T00:00:00Z'},contentDetails:{duration:'PT2M30S'}}]}};
    if(u.includes('youtubeanalytics.googleapis.com')) return {data:{columnHeaders:[{name:'elapsedVideoTimeRatio'},{name:'audienceWatchRatio'}],rows:[[0.01,1.2],[0.5,0.9],[0.99,0.5]]}};
    throw new Error('unexpected');
  }};
  const x=await connected(auth);
  try {
    let r=await x.client.callTool({name:'get_video_retention',arguments:{videoId:'abcdef12345'}});
    assert.equal(r.isError,undefined,JSON.stringify(r)); const result=JSON.parse(r.content[0].text);
    assert.equal(result.durationSeconds,150);assert.equal(result.startDate,'2025-01-02');assert.equal(result.rows[0][1],1.2);
    const q=calls.find(c=>c.u.includes('youtubeanalytics.googleapis.com'));assert.equal(q.params.ids,'channel==MINE');assert.equal(q.params.filters,'video==abcdef12345');assert.equal(q.params.metrics,'audienceWatchRatio');assert.equal(q.params.dimensions,'elapsedVideoTimeRatio');
    calls.length=0;owner='other-channel';r=await x.client.callTool({name:'get_video_retention',arguments:{videoId:'abcdef12345'}});assert.equal(r.isError,true);assert.equal(calls.some(c=>c.u.includes('youtubeanalytics.googleapis.com')),false);
    calls.length=0;r=await x.client.callTool({name:'get_video_retention',arguments:{videoId:'bad'}});assert.equal(r.isError,true);assert.equal(calls.length,0);
    r=await x.client.callTool({name:'get_video_retention',arguments:{videoId:'abcdef12345',extra:'x'}});assert.equal(r.isError,true);
  } finally {await x.close();}
});

test('history niches reject hosiery/fashion clickbait and pseudo-history', async () => {
  const { isRelevantVideo } = await import('../src/server/youtube-marketing/relevance.mjs');
  const { NICHES } = await import('../src/server/youtube-marketing/server.mjs');
  for (const title of ['The History of Brown Hosiery + How To Wear Them', 'Why Sheer Black Nylon Pantyhose Never Go Out of Style | Hosiery history', 'Unwrapping a Piece of Hosiery History – Vintage 1970\'s Fogal Stockings Try On', 'Why Do Grey Aliens Look Like Humans? | Ancient Aliens'])
    assert.equal(isRelevantVideo({ title }, NICHES.entire_history), false, title);
  assert.equal(isRelevantVideo({ title: 'The Entire History of the Byzantine Empire' }, NICHES.entire_history), true);
});

test('AI tutorial titles are rejected in every niche', async () => {
  const { isRelevantVideo, isAiTutorialTitle } = await import('../src/server/youtube-marketing/relevance.mjs');
  const { NICHES } = await import('../src/server/youtube-marketing/server.mjs');
  for (const title of ['I Made Viral Documentary Videos Using Only Claude Code (FREE PLUGIN)', 'I Made VIRAL Netflix Style Documentary Using Gemini 4 NEON - FULL TUTORIAL', 'Claude AI Can Now Create FULL Documentary Videos (FREE Method)', 'The Most Advanced Claude AI Documentary Animation Skill Yet']) {
    assert.equal(isAiTutorialTitle(title), true, title);
    assert.equal(isRelevantVideo({ title }, NICHES.entire_history), false, title);
  }
  assert.equal(isAiTutorialTitle('Project Gemini: The Missions That Took America to the Moon | Full Documentary'), false);
  assert.equal(isRelevantVideo({ title: 'The Entire History of the Ottoman Empire | Full Documentary' }, NICHES.entire_history), true);
});

test('entire_history finds big all-time channels and widens a too-small window instead of showing 2 videos', async () => {
  const { widenWindow } = await import('../src/server/youtube-marketing/server.mjs');
  const now = Date.now(); const ago = d => new Date(now - d * 86400000).toISOString(); const before = new Date(now).toISOString();
  assert.equal(widenWindow([ago(1), ago(2)], 7, before), 365);
  assert.equal(widenWindow(Array.from({length:12},(_,i)=>ago(20+i)), 7, before), 90);
  assert.equal(widenWindow(Array.from({length:12},()=>ago(3)), 7, before), 7);
  const calls=[]; const big='UC'+'b'.repeat(22);
  const auth={request:async ({url,params})=>{
    calls.push({url:String(url),params});
    if(String(url).includes('/search')) {
      if(!params.publishedAfter) return {data:{items:[{id:{videoId:'big1'},snippet:{channelId:big,title:'The ENTIRE History of China'}}]}};
      return {data:{items:[{id:{videoId:'s1'},snippet:{channelId:'UC'+'s'.repeat(22),title:'The ENTIRE History of Ireland'}}]}};
    }
    if(String(url).includes('/playlistItems')) { const ch=`UC${params.playlistId.slice(2)}`; return {data:{items:Array.from({length:8},(_,i)=>({snippet:{title:`The History of Rome part ${i}`,channelTitle:'C'},contentDetails:{videoId:`${ch.slice(0,4)}-${i}`,videoPublishedAt:ago(i===0?2:10+i*3)}}))}}; }
    if(String(url).includes('/channels')) return {data:{items:(Array.isArray(params.id)?params.id:params.id.split(',')).map(id=>({id,snippet:{title:id===big?'Historically':'Small'}}))}};
    if(String(url).includes('/videos')) return {data:{items:(Array.isArray(params.id)?params.id:params.id.split(',')).map(id=>({id,snippet:{title:`The History of Rome ${id}`,channelId:id.startsWith('UCbb')?big:'UC'+'s'.repeat(22),channelTitle:'C',publishedAt:ago(id.endsWith('-0')?2:10+Number(id.split('-')[1])*3)},statistics:{viewCount:id.startsWith('UCbb')?'5000000':'3000'},contentDetails:{duration:'PT12M'}}))}};
    throw new Error('unexpected URL '+url);
  }};
  const x=await connected(auth);
  try {
    const result=await x.client.callTool({name:'research_competitor_channels',arguments:{niche:'entire_history',days:7,duration:'medium'}});
    assert.equal(result.isError,undefined,result.content[0].text);
    const data=JSON.parse(result.content[0].text);
    assert.equal(data.channels[0].name,'Historically');
    assert.equal(data.requestedDays,7);
    assert.ok(data.days>7);
    assert.ok(data.research.videoCount>2);
    const searches=calls.filter(c=>c.url.includes('/search'));
    assert.equal(searches.filter(c=>!c.params.publishedAfter).length,1);
  } finally {await x.close();}
});

test('2D Animation targets illustrated history topics rather than finance metadata', async () => {
  const { NICHES } = await import('../src/server/youtube-marketing/server.mjs');
  const { isRelevantVideo } = await import('../src/server/youtube-marketing/relevance.mjs');
  const config=NICHES.vault_verse;
  assert.ok(config.queries.every(q => /history/i.test(q) && /animat/i.test(q)));
  assert.ok(config.evergreenQueries.some(q=>/entire history/i.test(q)));
  assert.ok(config.seedChannels.includes('UCYjRQ6T2BxBnJtPytI9OnNg')); // History in Minutes
  assert.ok(config.seedChannels.includes('UC-q0RDBWjYlYA2KkPzq0WSQ')); // Genius History
  for (const title of [
    'Korea Survived Every Empire. Then It Was Split in One Night.',
    'The ENTIRE History of Japan: The Country Earthquakes Built',
    'Rome Never Really Fell: The Full Story of Rome',
    'The ENTIRE History of China in 17 Minutes',
    'The ENTIRE History of Judaism in 18 Minutes',
    'The ENTIRE History of Hinduism, From the Indus to Today, in 18 Minutes',
    'The ENTIRE History of Canada in 15 Minutes',
    'The ENTIRE History of Christianity in 15 Minutes',
    'The ENTIRE History of Germany in 32 Minutes [NO AI]',
    'The ENTIRE History of India in 16 Minutes',
  ]) assert.equal(isRelevantVideo({title,description:'',channelTitle:'History in Minutes'},config),true,title);
  for (const title of ['Why the US Dollar Dominates the World | The Power of Money','The History of Luxury: 5,000 Years of Power, Wealth and Desire','The Diamond Cartel'])
    assert.equal(isRelevantVideo({title,description:'history'},config),false,title);
  for (const sample of [
    { title: 'What If The Mongol Empire Had A Battle Royale? #1', channelTitle: 'Geo Map Animations' },
    { title: 'Which Countries LOVE and HATE the Roman Empire?', channelTitle: 'Geo Map Animations' },
    { title: 'The King Who Gave Away Everything: The Collapse of Harshavardhana', channelTitle: 'AIR - UPSC UNCOVERED' },
    { title: 'BUDDHISM : THE UNTOLD STORY | ASHOKA | NALANDA | ANCIENT', channelTitle: 'AIR - UPSC UNCOVERED' },
    { title: 'CBSE Class 12 History Pre-Board Exam Tomorrow | Most Important Map Work', channelTitle: 'DSR STUDY POINT 2' },
    { title: 'History of the Mauryan Empire', description: 'మౌర్య సామ్రాజ్యం యొక్క పూర్తి చరిత్ర మరియు ముఖ్యమైన యుద్ధాల గురించి తెలుసుకోండి.' },
    { title: 'Ancient Indian History Documentary', defaultAudioLanguage: 'te' },
    { title: 'Ancient Roman Empire Explained', defaultAudioLanguage: 'hi' },
    { title: 'Ancient Empire Story', channelTitle: 'తెలుగు చరిత్ర' },
  ]) assert.equal(isRelevantVideo(sample, config), false, JSON.stringify(sample));
});

test('2D market research discovers historical explainers, filters financial videos, and keeps channel data', async () => {
  const calls=[];const published=new Date(Date.now()-86400000).toISOString();const history='UC'+'h'.repeat(22);const finance='UC'+'f'.repeat(22);
  const { NICHES } = await import('../src/server/youtube-marketing/server.mjs');
  const auth={request:async ({url,params})=>{
    calls.push({url:String(url),params});
    if(String(url).includes('/search')) return {data:{items:[
      {id:{videoId:'history1'},snippet:{channelId:history,title:'The ENTIRE History of Japan: The Country Earthquakes Built'}},
      {id:{videoId:'money1'},snippet:{channelId:finance,title:'Why the US Dollar Dominates the World | The Power of Money'}}
    ]}};
    if(String(url).includes('/playlistItems')) {
      if (params.playlistId !== `UU${history.slice(2)}`) return {data:{items:[]}};
      return {data:{items:[
        {snippet:{title:'The ENTIRE History of Japan: The Country Earthquakes Built',channelTitle:'History'},contentDetails:{videoId:'history1',videoPublishedAt:published}},
        {snippet:{title:'The History of Luxury: 5,000 Years of Power, Wealth and Desire',channelTitle:'History'},contentDetails:{videoId:'luxury1',videoPublishedAt:published}}
      ]}};
    }
    if(String(url).includes('/channels')) return {data:{items:[{id:history,snippet:{title:'History'}}]}};
    if(String(url).includes('/videos')) return {data:{items:[{id:'history1',snippet:{title:'The ENTIRE History of Japan: The Country Earthquakes Built',channelId:history,channelTitle:'History',publishedAt:published},statistics:{viewCount:'3600'},contentDetails:{duration:'PT18M16S'}}]}};
    throw Error('unexpected request');
  }};
  const x=await connected(auth);
  try {
    const res=await x.client.callTool({name:'research_competitor_channels',arguments:{niche:'vault_verse',days:30,duration:'medium'}});
    assert.equal(res.isError,undefined,res.content[0].text);const data=JSON.parse(res.content[0].text);
    assert.equal(data.channels.length,1);assert.equal(data.channels[0].id,history);assert.equal(data.research.videos[0].viewCount,3600);
    assert.equal(calls.filter(c=>c.url.includes('/playlistItems')).length,NICHES.vault_verse.seedChannels.length+1);
    assert.equal(calls.filter(c=>c.url.includes('/search')).length,NICHES.vault_verse.evergreenQueries.length+NICHES.vault_verse.queries.length);
  } finally {await x.close();}
});
