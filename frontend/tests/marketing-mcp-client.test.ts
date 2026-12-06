import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { getMcpChannelResearch, getMcpNicheResearch, callMarketingMcp } from '../src/lib/youtube/marketing-mcp';
function storage() { const m = new Map<string,string>(); return {getItem:(k:string) => m.get(k) ?? null, setItem:(k:string,v:string) => m.set(k,v), removeItem:(k:string) => m.delete(k)}; }
const original = globalThis.fetch;
afterEach(() => {globalThis.fetch = original; Reflect.deleteProperty(globalThis, 'window'); Reflect.deleteProperty(globalThis,'localStorage');});
test('MCP research sends each token only to same-origin route, converts its real outputs', async () => {
  const local = storage(); local.setItem('nurauto_yt_token', JSON.stringify({accessToken:'token-A', expiresAt:Date.now()+100000, scope:'readonly'}));
  Object.assign(globalThis,{localStorage:local, window:{localStorage:local}});
  globalThis.fetch = async (url, opts) => {
    assert.match(String(url), /^\/marketing-mcp\?tool=/); assert.equal((opts?.headers as Record<string,string>).Authorization,'Bearer token-A');
    return String(url).includes('get_channel_overview') ? Response.json({data:{id:'A',title:'My Channel'}}) : Response.json({data:[{id:'v1',title:'History mystery',viewCount:20,likeCount:1,commentCount:0}]});
  };
  const result = await getMcpChannelResearch(); assert.equal(result.channelId,'A'); assert.equal(result.source,'channel'); assert.equal(result.videos?.[0]?.viewCount,20);
});
test('missing or disconnected token never makes a network request', async () => {
  const local=storage(); Object.assign(globalThis,{localStorage:local,window:{localStorage:local}});
  globalThis.fetch = async () => { throw new Error('unexpected fetch'); };
  await assert.rejects(() => callMarketingMcp('get_channel_overview'), /brauzer YouTube ruxsati/);
  local.setItem('nurauto_yt_token',JSON.stringify({accessToken:'abc',expiresAt:Date.now()+100000})); local.setItem('nurauto_youtube_connected','0');
  await assert.rejects(() => callMarketingMcp('get_channel_overview'), /brauzer YouTube ruxsati/);
});


test('selected niche is sent to MCP and returns researched videos, not channel-only data', async () => {
  const local=storage(); local.setItem('nurauto_yt_token',JSON.stringify({accessToken:'token-A',expiresAt:Date.now()+100000})); Object.assign(globalThis,{localStorage:local,window:{localStorage:local}});
  globalThis.fetch = async (url) => { assert.equal(String(url), '/marketing-mcp?tool=search_niche_videos&niche=history'); return Response.json({data:{niche:'Uncover History',videos:[{title:'History',viewCount:5}]}}); };
  const research = await getMcpNicheResearch('history'); assert.equal(research.niche,'Uncover History'); assert.equal(research.source,undefined);
});
