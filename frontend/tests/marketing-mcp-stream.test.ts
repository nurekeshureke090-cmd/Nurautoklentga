import test, {afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {streamCompetitorResearch} from '../src/lib/youtube/marketing-mcp';
const oldFetch=globalThis.fetch;
function setup() {
  const m=new Map<string,string>(); m.set('nurauto_yt_token',JSON.stringify({accessToken:'testtoken',expiresAt:Date.now()+60000,scope:''}));
  const local={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>m.set(k,v),removeItem:(k:string)=>m.delete(k)};
  Object.assign(globalThis,{window:{localStorage:local},localStorage:local});
}
afterEach(()=>{globalThis.fetch=oldFetch;Reflect.deleteProperty(globalThis,'window');Reflect.deleteProperty(globalThis,'localStorage');});
test('stream delivers a video before the final sample, including fragmented NDJSON',async()=>{
  setup(); const encoder=new TextEncoder();
  const p={type:'progress',completed:1,total:2,data:{channelId:'c',videos:[{videoId:'v',title:'First',channelId:'c',channelTitle:'Channel',publishedAt:'2026-01-01',thumbnail:''}]}};
  const f={type:'result',data:{channels:[{id:'c'}],research:{videoCount:1},topVideos:[{videoId:'v'}]}};
  const line=JSON.stringify(p)+'\n'+JSON.stringify(f)+'\n';
  globalThis.fetch=async(url,init)=>{assert.match(String(url),/stream=1/);assert.equal((init?.headers as any).Authorization,'Bearer testtoken');return new Response(new ReadableStream({start(c){c.enqueue(encoder.encode(line.slice(0,35)));c.enqueue(encoder.encode(line.slice(35)));c.close();}}));};
  const seen:string[]=[]; const final=await streamCompetitorResearch('history',30,x=>seen.push(x.videos[0]!.title));
  assert.deepEqual(seen,['First']); assert.equal(final.research.videoCount,1);
});
test('stream errors do not return a final sample for AI analysis',async()=>{
  setup(); globalThis.fetch=async()=>new Response('{"type":"error","message":"Quota exceeded"}\n');
  await assert.rejects(()=>streamCompetitorResearch('history',30,()=>{}),/Quota exceeded/);
});
