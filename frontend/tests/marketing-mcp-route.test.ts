import test from 'node:test';
import assert from 'node:assert/strict';
import { google } from 'googleapis';
import { POST } from '../src/app/marketing-mcp/route';
const mk = (tool:string, token?:string, origin='https://site.example') => new Request(`https://site.example/marketing-mcp?tool=${tool}`, {method:'POST',headers:{origin,host:'site.example',...(token ? {authorization:`Bearer ${token}`} : {})}});
test('MCP route rejects cross-origin, non-read tools and missing token', async () => {
  assert.equal((await POST(mk('get_channel_overview','token','https://evil.example'))).status,403);
  assert.equal((await POST(mk('upload_video','token'))).status,400);
  assert.equal((await POST(mk('get_channel_overview'))).status,401);
  assert.equal((await POST(mk('search_niche_videos','token'))).status,400);
  assert.equal((await POST(mk('search_niche_videos&niche=__proto__','token'))).status,400);
  const normalized = new Request('http://0.0.0.0:3100/marketing-mcp?tool=upload_video', {method:'POST', headers:{origin:'http://localhost:3100',host:'localhost:3100',authorization:'Bearer token'}});
  assert.equal((await POST(normalized)).status,400);
});
test('MCP route uses request-scoped auth, not cached channel or credentials', async () => {
  const proto = google.auth.OAuth2.prototype as any; const original = proto.request;
  proto.request = async function () { const token = this.credentials.access_token; await Promise.resolve(); return {data:{items:[{id:token, snippet:{title:`Channel ${token}`}, statistics:{viewCount:'1',videoCount:'2'}}]}}; };
  try {
    const [a,b] = await Promise.all([POST(mk('get_channel_overview','userA')),POST(mk('get_channel_overview','userB'))]);
    assert.equal(a.status,200); assert.equal(b.status,200);
    assert.equal((await a.json()).data.id,'userA'); assert.equal((await b.json()).data.id,'userB');
    assert.match(a.headers.get('cache-control') ?? '',/no-store/);
  } finally { proto.request = original; }
});
test('bounded competitor route requires a supported period and niche', async () => {
  assert.equal((await POST(mk('research_competitor_channels&niche=history','token'))).status,400);
  assert.equal((await POST(mk('research_competitor_channels&niche=history&days=366','token'))).status,400);
  assert.equal((await POST(mk('research_competitor_channels&niche=__proto__&days=30','token'))).status,400);
  assert.equal((await POST(mk('get_channel_overview&days=30','token'))).status,400);
  assert.equal((await POST(mk('research_competitor_channels&niche=history&days=30&duration=short','token'))).status,400);
  assert.equal((await POST(mk('validate_topic_videos&days=30&duration=medium','token'))).status,400);
  assert.equal((await POST(mk('validate_topic_videos&days=30&duration=short&query=history','token'))).status,400);
  assert.equal((await POST(mk('get_channel_overview&query=history','token'))).status,400);
});
test('MCP search streams real search results before final statistics', async () => {
  const proto = google.auth.OAuth2.prototype as any; const original = proto.request;
  const published = new Date(Date.now() - 86400000).toISOString();
  let finishDetails!: () => void; const gate = new Promise<void>(resolve => { finishDetails = resolve; });
  proto.request = async function ({url, params}: any) {
    if (String(url).includes('/search')) return {data:{items:[{id:{videoId:'abc'},snippet:{channelId:'UCchannelchannelchannel1',title:'Real history video'}}]}};
    if (String(url).includes('/playlistItems')) { assert.equal(params.playlistId,'UUchannelchannelchannel1'); return {data:{items:[{snippet:{title:'Real history video',channelTitle:'Real channel',thumbnails:{medium:{url:'https://i.ytimg.com/vi/abc/mqdefault.jpg'}}},contentDetails:{videoId:'abc',videoPublishedAt:published}}]}}; }
    if (String(url).includes('/channels')) return {data:{items:[{id:'UCchannelchannelchannel1',snippet:{title:'Real channel'}}]}};
    if (String(url).includes('/videos')) { await gate; return {data:{items:[{id:'abc',snippet:{title:'Real history video',channelId:'UCchannelchannelchannel1',channelTitle:'Real channel',publishedAt:published},statistics:{viewCount:'300'},contentDetails:{duration:'PT1M'}}]}}; }
    throw new Error('unexpected');
  };
  try {
    const response=await POST(mk('research_competitor_channels&niche=history&days=30&stream=1','token'));
    assert.equal(response.status,200); assert.match(response.headers.get('content-type') ?? '',/ndjson/);
    const reader=response.body!.getReader(); const decoder=new TextDecoder();
    const first=await reader.read(); const progress=JSON.parse(decoder.decode(first.value).trim());
    assert.equal(progress.type,'progress'); assert.equal(progress.completed,1); assert.equal(progress.total,1); assert.equal(progress.data.videos[0].title,'Real history video');
    finishDetails(); let rest=''; while (true) {const part=await reader.read(); if(part.done) break;rest+=decoder.decode(part.value,{stream:true});}
    const final=JSON.parse(rest.trim()); assert.equal(final.type,'result'); assert.equal(final.data.research.videos[0].viewCount,300);
  } finally { finishDetails(); proto.request=original; }
});
