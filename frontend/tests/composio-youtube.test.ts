import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { composioOwner, createReadOnlyYouTubeAuth, getApprovedYouTubeScopes, scopesMatch, safeConnectUrl } from '../src/server/composio/youtube';
import { createYouTubeMarketingServer } from '../src/server/youtube-marketing/server.mjs';

const scopes='https://www.googleapis.com/auth/youtube.readonly';
const config = { toolkit:{slug:'youtube'}, status:'ENABLED', credentials:{scopes} };
test('Composio identity is verified, per user, and never shared with guests',()=>{
  const old=process.env.JWT_SECRET; process.env.JWT_SECRET='a-long-test-secret-0123456789abcdef';
  try {
    const token=(id:string)=>'Bearer '+jwt.sign({userId:1,googleId:id},process.env.JWT_SECRET!,{expiresIn:60});
    const first=composioOwner(token('12345678901234567890'));
    assert.match(first,/^nurauto_[a-f0-9]{64}$/); assert.equal(first,composioOwner(token('12345678901234567890'))); assert.notEqual(first,composioOwner(token('99999999999999999999')));
    assert.throws(()=>composioOwner(token('guest-user')),/AUTH_REQUIRED/); assert.throws(()=>composioOwner('Bearer invalid'),/AUTH_REQUIRED/);
    assert.throws(()=>composioOwner('Bearer '+jwt.sign({googleId:'12345678901234567890'},'wrong',{expiresIn:60})),/AUTH_REQUIRED/);
  } finally {if(old===undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET=old;}
});
test('accept approved scopes while refusing missing, unknown or unverified config and unsafe redirects',()=>{
  getApprovedYouTubeScopes(config);
  const broader = `${scopes} https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.force-ssl https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.channel-memberships.creator https://www.googleapis.com/auth/youtubepartner https://www.googleapis.com/auth/youtubepartner-channel-audit https://www.googleapis.com/auth/yt-analytics.readonly`;
  const approved = getApprovedYouTubeScopes({...config,credentials:{scopes:broader}},true);
  assert.equal(approved.length,8); assert.equal(scopesMatch([...approved].reverse(),approved),true); assert.equal(scopesMatch(approved.slice(1),approved),false);
  assert.throws(()=>getApprovedYouTubeScopes({...config,credentials:{scopes:`${broader} https://www.googleapis.com/auth/gmail.modify`}}),/YOUTUBE_CONFIG_REQUIRED/);
  assert.throws(()=>getApprovedYouTubeScopes({...config,credentials:{}}),/YOUTUBE_CONFIG_REQUIRED/);
  assert.throws(()=>getApprovedYouTubeScopes({...config,toolkit:{slug:'gmail'}}),/YOUTUBE_CONFIG_REQUIRED/);
  assert.ok(safeConnectUrl('https://connect.composio.dev/link/example'));
  assert.equal(safeConnectUrl('https://connect.composio.dev.attacker.example/link'),null);
  assert.equal(safeConnectUrl('http://connect.composio.dev/link'),null);
});
test('Composio proxy uses the existing MCP search and forbids writes and other endpoints', async()=>{
  const calls: Array<{endpoint:string;method:string;parameters?:Array<{name:string;value:string|number}>}>=[];
  const auth=createReadOnlyYouTubeAuth({proxyExecute:async(params:any)=>{
    calls.push(params);
    if (params.endpoint.endsWith('/search')) return { resultType:'completed', status:200, data:{items:[{id:{videoId:'v1'},snippet:{title:'History',channelId:'c1',channelTitle:'Channel'}}]} };
    if (params.endpoint.endsWith('/videos')) return {resultType:'completed',status:200,data:{items:[{id:'v1',snippet:{title:'History',channelId:'c1',channelTitle:'Channel',publishedAt:'2026-01-01'},statistics:{viewCount:'500'},contentDetails:{duration:'PT5M'}}]}};
    throw new Error('unexpected');
  }} as any);
  const server=createYouTubeMarketingServer(auth); const client=new Client({name:'test',version:'1'}); const [ct,st]=InMemoryTransport.createLinkedPair();
  try {
    await server.connect(st); await client.connect(ct);
    const result=await client.callTool({name:'search_niche_videos',arguments:{niche:'history'}});
    assert.equal(result.isError,undefined,JSON.stringify(result));
    assert.equal(JSON.parse((result.content as any)[0].text).videos[0].viewCount,500);
    assert.equal(calls.length,3); assert.ok(calls.every(c=>c.method==='GET' && c.endpoint.startsWith('https://youtube.googleapis.com/youtube/v3/')));
    assert.ok(calls.some(c=>c.parameters?.some(p=>p.name==='q' && p.value==='hidden history')));
    await assert.rejects(()=>auth.request({url:'https://youtube.googleapis.com/youtube/v3/videos',method:'POST'}),/Unsupported/);
    await assert.rejects(()=>auth.request({url:'https://example.com/youtube/v3/videos'}),/Unsupported/);
    await assert.rejects(()=>auth.request({url:'https://youtube.googleapis.com/youtube/v3/commentThreads'}),/Unsupported/);
  } finally {await client.close();await server.close();}
});

test('routes reject unauthenticated, cross-origin and unsupported Composio tools without network access', async()=>{
  const {POST: connect}=await import('../src/app/api/composio-youtube/route');
  const {POST: marketing}=await import('../src/app/marketing-mcp/route');
  const headers={origin:'https://example.test',host:'example.test','x-forwarded-proto':'https'};
  let response=await connect(new Request('https://example.test/api/composio-youtube?action=status',{method:'POST',headers:{...headers,origin:'https://evil.test'}}));
  assert.equal(response.status,403);
  response=await connect(new Request('https://example.test/api/composio-youtube?action=status',{method:'POST',headers}));
  assert.equal(response.status,401);
  response=await marketing(new Request('https://example.test/marketing-mcp?tool=get_analytics_over_time',{method:'POST',headers:{...headers,'x-nurauto-youtube-provider':'composio'}}));
  assert.equal(response.status,400);
  response=await marketing(new Request('https://example.test/marketing-mcp?tool=search_niche_videos&niche=history',{method:'POST',headers:{...headers,'x-nurauto-youtube-provider':'composio'}}));
  assert.equal(response.status,401);
});


test('retention requires Analytics read-only scope and proxies only its fixed GET endpoint', async()=>{
  const analytics='https://www.googleapis.com/auth/yt-analytics.readonly';
  assert.throws(()=>getApprovedYouTubeScopes(config,true),/YOUTUBE_CONFIG_REQUIRED/);
  getApprovedYouTubeScopes({...config,credentials:{scopes:`${scopes} ${analytics}`}},true);
  getApprovedYouTubeScopes({...config,credentials:{scopes:`${scopes} ${analytics} https://www.googleapis.com/auth/youtube.force-ssl`}},true);
  const calls:any[]=[];
  const auth=createReadOnlyYouTubeAuth({proxyExecute:async (p:any)=>{
    calls.push(p);
    if(p.endpoint.endsWith('/channels')) return {resultType:'completed',status:200,data:{items:[{id:'my-channel'}]}};
    if(p.endpoint.endsWith('/videos')) return {resultType:'completed',status:200,data:{items:[{id:'abcdef12345',snippet:{channelId:'my-channel',title:'Video',publishedAt:'2025-01-01T00:00:00Z'},contentDetails:{duration:'PT1M'}}]}};
    if(p.endpoint==='https://youtubeanalytics.googleapis.com/v2/reports') return {resultType:'completed',status:200,data:{columnHeaders:[{name:'elapsedVideoTimeRatio'},{name:'audienceWatchRatio'}],rows:[[0.01,1.1],[0.5,0.8],[0.99,0.5]]}};
    throw new Error('unexpected');
  }} as any);
  const server=createYouTubeMarketingServer(auth),client=new Client({name:'test',version:'1'});const [ct,st]=InMemoryTransport.createLinkedPair();
  try {
    await server.connect(st);await client.connect(ct);
    const result=await client.callTool({name:'get_video_retention',arguments:{videoId:'abcdef12345'}});
    assert.equal(result.isError,undefined,JSON.stringify(result));
    assert.equal(JSON.parse((result.content as any)[0].text).durationSeconds,60);
    const report=calls.find(c=>c.endpoint.includes('youtubeanalytics'));
    assert.equal(report.method,'GET');assert.ok(report.parameters.some((p:any)=>p.name==='filters' && p.value==='video==abcdef12345'));
    await assert.rejects(()=>auth.request({url:'https://youtubeanalytics.googleapis.com/v2/reports',method:'POST'}),/Unsupported/);
    await assert.rejects(()=>auth.request({url:'https://youtubeanalytics.googleapis.com/v2/other'}),/Unsupported/);
  } finally {await client.close();await server.close();}
});

test('retention route validates video IDs before connecting',async()=>{
  const {POST}=await import('../src/app/marketing-mcp/route');
  const headers={origin:'https://example.test',host:'example.test','x-forwarded-proto':'https','x-nurauto-youtube-provider':'composio'};
  assert.equal((await POST(new Request('https://example.test/marketing-mcp?tool=get_video_retention&videoId=bad',{method:'POST',headers}))).status,400);
  assert.equal((await POST(new Request('https://example.test/marketing-mcp?tool=get_video_retention&videoId=abcdef12345',{method:'POST',headers}))).status,401);
});
