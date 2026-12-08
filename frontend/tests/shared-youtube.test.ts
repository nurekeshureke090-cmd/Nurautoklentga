import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {createSharedYouTubeAuth,requireSharedYouTubeUser,reserveSharedYouTubeQuota} from '../src/server/youtube/shared';
import {createYouTubeMarketingServer} from '../src/server/youtube-marketing/server.mjs';

test('site shared key requires a verified site token, rejects guests and fake tokens',()=>{
  const previous=process.env.JWT_SECRET;process.env.JWT_SECRET='a-strong-test-secret-0123456789abcdef';
  try {
    const token=(id:string)=>`Bearer ${jwt.sign({googleId:id},process.env.JWT_SECRET!,{expiresIn:60})}`;
    assert.throws(()=>requireSharedYouTubeUser(token('guest-user')),/AUTH_REQUIRED/);assert.equal(requireSharedYouTubeUser(token('12345678901234567890')),'12345678901234567890');
    assert.throws(()=>requireSharedYouTubeUser('Bearer bad'),/AUTH_REQUIRED/);
    assert.throws(()=>requireSharedYouTubeUser(`Bearer ${jwt.sign({googleId:'guest-user'},'wrong',{expiresIn:60})}`),/AUTH_REQUIRED/);
    assert.throws(()=>requireSharedYouTubeUser(`Bearer ${jwt.sign({googleId:'guest-user'},process.env.JWT_SECRET!)}`),/AUTH_REQUIRED/);
    process.env.JWT_SECRET='short';assert.throws(()=>requireSharedYouTubeUser(token('guest-user')),/SITE_AUTH_NOT_CONFIGURED/);
  } finally {if(previous===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=previous;}
});

test('shared key stays server-side, powers real MCP public search, forbids writes and private Analytics',async()=>{
  const calls:Array<{url:string;headers:Headers}>=[];
  const mock=async (input:RequestInfo|URL,init?:RequestInit)=>{
    const url=String(input);const headers=new Headers(init?.headers);calls.push({url,headers});
    assert.equal(headers.get('x-goog-api-key'),'server-secret-test');assert.doesNotMatch(url,/server-secret-test/);
    if(url.includes('/search')) return Response.json({items:[{id:{videoId:'v1'},snippet:{title:'History',channelId:'c1',channelTitle:'Channel'}}]});
    if(url.includes('/videos')) return Response.json({items:[{id:'v1',snippet:{title:'History',channelId:'c1',channelTitle:'Channel',publishedAt:'2025-01-01'},statistics:{viewCount:'500'},contentDetails:{duration:'PT5M'}}]});
    throw new Error('unexpected');
  };
  const auth=createSharedYouTubeAuth('server-secret-test',mock as typeof fetch);
  const server=createYouTubeMarketingServer(auth),client=new Client({name:'test',version:'1'}),[ct,st]=InMemoryTransport.createLinkedPair();
  try {
    await server.connect(st);await client.connect(ct);
    const result=await client.callTool({name:'search_niche_videos',arguments:{niche:'history'}});
    assert.equal(result.isError,undefined,JSON.stringify(result));assert.equal(JSON.parse((result.content as any)[0].text).videos[0].viewCount,500);
    assert.equal(calls.length,3);assert.ok(calls.every(c=>!c.url.includes('server-secret-test')));
    await assert.rejects(()=>auth.request({url:'https://youtube.googleapis.com/youtube/v3/videos',method:'POST'}),/Unsupported/);
    await assert.rejects(()=>auth.request({url:'https://youtubeanalytics.googleapis.com/v2/reports'}),/Unsupported/);
    await assert.rejects(()=>auth.request({url:'https://evil.test/youtube/v3/videos'}),/Unsupported/);
    await assert.rejects(()=>auth.request({url:'https://youtube.googleapis.com/youtube/v3/videos?key=stolen'}),/Invalid/);
  } finally {await client.close();await server.close();}
});

test('shared route rejects private tools and missing credentials before any provider call',async()=>{
  const {POST}=await import('../src/app/marketing-mcp/route');const old=process.env.JWT_SECRET;const oldKey=process.env.SHARED_YOUTUBE_API_KEY;
  process.env.JWT_SECRET='a-strong-test-secret-0123456789abcdef';delete process.env.SHARED_YOUTUBE_API_KEY;
  try {
    const token=jwt.sign({googleId:'12345678901234567890'},process.env.JWT_SECRET,{expiresIn:60});
    const headers={origin:'https://example.test',host:'example.test','x-nurauto-youtube-provider':'shared',authorization:`Bearer ${token}`};
    assert.equal((await POST(new Request('https://example.test/marketing-mcp?tool=get_video_retention&videoId=abcdef12345',{method:'POST',headers}))).status,400);
    assert.equal((await POST(new Request('https://example.test/marketing-mcp?tool=search_niche_videos&niche=history',{method:'POST',headers:{...headers,authorization:'Bearer invalid'}}))).status,401);
    assert.equal((await POST(new Request('https://example.test/marketing-mcp?tool=search_niche_videos&niche=history',{method:'POST',headers}))).status,503);
  } finally {if(old===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=old;if(oldKey===undefined)delete process.env.SHARED_YOUTUBE_API_KEY;else process.env.SHARED_YOUTUBE_API_KEY=oldKey;}
});

test('Mongo quota reserves both per-user and global units atomically and fails closed',async()=>{
  let total=0; const users:Record<string,number>={}; let operations=0;
  const collection = {
    async updateOne(filter:any,update:any,options:any) {
      operations++;
      assert.equal(options.writeConcern.w,'majority');
      if (options.upsert) { assert.equal(update.$setOnInsert.total,0);assert.ok(update.$setOnInsert.expiresAt instanceof Date);return {acknowledged:true,matchedCount:1}; }
      const field=Object.keys(update.$inc).find(key=>key.startsWith('users.'))!;
      assert.ok(!field.includes('12345678901234567890'));
      const cost=update.$inc.total;
      assert.equal(filter.total.$lte,8000-cost);
      assert.equal(filter.$or[1][field].$lte,1500-cost);
      if (total > filter.total.$lte || (users[field] ?? 0) > filter.$or[1][field].$lte) return {acknowledged:true,matchedCount:0};
      total+=cost;users[field]=(users[field] ?? 0)+cost;
      return {acknowledged:true,matchedCount:1};
    },
  };
  const get=async()=>collection as any;
  const user='12345678901234567890';
  const outcomes=await Promise.allSettled(Array.from({length:10},()=>reserveSharedYouTubeQuota(user,'research_competitor_channels',get)));
  // 300 units per competitor run, 1500 per user per day: five runs fit.
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,5);
  assert.equal(total,1500);assert.equal(operations,20);
  await assert.rejects(()=>reserveSharedYouTubeQuota(user,'validate_topic_videos',get),/QUOTA_EXCEEDED/);
  await assert.rejects(()=>reserveSharedYouTubeQuota(user,'validate_topic_videos',async()=>{throw new Error('private URI')}),/QUOTA_UNAVAILABLE/);
  await assert.rejects(()=>reserveSharedYouTubeQuota('guest-user','validate_topic_videos',get),/QUOTA_UNAVAILABLE/);
});

test('global quota cannot be bypassed by spreading searches across users',async()=>{
  let total=0; const users:Record<string,number>={};
  const collection={async updateOne(filter:any,update:any,options:any){
    if(options.upsert)return {acknowledged:true,matchedCount:1};
    const field=Object.keys(update.$inc).find(key=>key.startsWith('users.'))!; const amount=update.$inc.total;
    if(total>filter.total.$lte || (users[field]??0)>filter.$or[1][field].$lte)return {acknowledged:true,matchedCount:0};
    total+=amount;users[field]=(users[field]??0)+amount;return {acknowledged:true,matchedCount:1};
  }};
  const get=async()=>collection as any;
  for(let i=0;i<20;i++)await reserveSharedYouTubeQuota(String(100000+i),'research_competitor_channels',get);
  for(let i=0;i<8;i++)await reserveSharedYouTubeQuota(String(200000+i),'search_niche_videos',get);
  assert.equal(total,8000);
  await assert.rejects(()=>reserveSharedYouTubeQuota('300000','validate_topic_videos',get),/QUOTA_EXCEEDED/);
});

test('shared cache keys are stable and expired or broken caches read as misses',async()=>{
  const {sharedCacheKey,readSharedYouTubeCache,writeSharedYouTubeCache}=await import('../src/server/youtube/shared');
  assert.equal(sharedCacheKey('t',{b:1,a:2}),sharedCacheKey('t',{a:2,b:1})); assert.notEqual(sharedCacheKey('t',{a:1}),sharedCacheKey('t',{a:2}));
  const docs=new Map<string,any>();
  const col={async findOne(f:any){return docs.get(f._id)??null;},async updateOne(f:any,u:any){docs.set(f._id,{_id:f._id,...u.$set});return {acknowledged:true};}};
  const get=async()=>col as any;
  await writeSharedYouTubeCache('k',{ok:1},get); assert.deepEqual(await readSharedYouTubeCache('k',get),{ok:1});
  await writeSharedYouTubeCache('old',{ok:1},get,-1); assert.equal(await readSharedYouTubeCache('old',get),null);
  assert.equal(await readSharedYouTubeCache('k',async()=>{throw new Error('down');}),null);
});
