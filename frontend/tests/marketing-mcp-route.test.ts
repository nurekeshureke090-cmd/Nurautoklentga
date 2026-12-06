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
});
