import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { youtubeApi, scriptApi } from '../src/lib/api';
import { backendCookiePath } from '../src/lib/backend-cookie-path';
import { defaultFlowStyleForNiche, isDefaultFlowStyle } from '../src/lib/flow-extension';
const original=globalThis.fetch;
function storage(){ const m=new Map<string,string>(); return { getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>m.set(k,v),removeItem:(k:string)=>m.delete(k) }; }
function setup(token:string) { const local=storage(), session=storage(); local.setItem('nurauto_access_token',token); Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}}); return local; }
const jwt=(googleId:string)=>`x.${Buffer.from(JSON.stringify({googleId})).toString('base64url')}.x`;
afterEach(()=>{globalThis.fetch=original; for(const k of ['window','localStorage','sessionStorage']) Reflect.deleteProperty(globalThis,k);});
test('proxy cookie path is scoped to public auth routes and logout as well as refresh',()=>{
  assert.equal(backendCookiePath('refreshToken=value; Path=/auth; HttpOnly; SameSite=Lax'),'refreshToken=value; Path=/backend/auth; HttpOnly; SameSite=Lax');
  assert.match(backendCookiePath('refreshToken=; Path=/auth/refresh; Expires=Thu, 01 Jan 1970 00:00:00 GMT'),/Path=\/backend\/auth\/refresh/);
  assert.equal(backendCookiePath('x=y; Path=/author'), 'x=y; Path=/author');
});
test('expired guest radar re-enters guest mode after unsuccessful refresh',async()=>{
  const local=setup(jwt('guest-user')); const fresh=jwt('guest-user')+'.new'; const calls:string[]=[];
  globalThis.fetch=async (url)=>{calls.push(String(url)); if(String(url).endsWith('/auth/refresh')) return Response.json({success:false},{status:401}); if(String(url).endsWith('/auth/guest')) return Response.json({success:true,data:{accessToken:fresh}}); return calls.filter(c=>c.endsWith('/youtube/radar')).length===1 ? Response.json({success:false,message:'Invalid or expired token'},{status:401}) : Response.json({success:true,data:{ok:true}});};
  assert.deepEqual(await youtubeApi.radar({seeds:['documentary'],days:14}),{ok:true}); assert.equal(local.getItem('nurauto_access_token'),fresh); assert.deepEqual(calls,['/backend/youtube/radar','/backend/auth/refresh','/backend/auth/guest','/backend/youtube/radar']);
});
test('expired authenticated user never silently becomes guest',async()=>{
  setup(jwt('real-user')); const calls:string[]=[];
  globalThis.fetch=async(url)=>{calls.push(String(url));return Response.json({success:false,message:String(url).endsWith('/refresh')?'Refresh token not found':'Invalid or expired token'},{status:401});};
  await assert.rejects(()=>youtubeApi.radar({seeds:['documentary'],days:14}),/sessiyasi tugagan/); assert.equal(calls.some(x=>x.endsWith('/guest')),false);
});
test('provider 401 never clears site auth or replays a paid call',async()=>{
  const local=setup(jwt('real-user'));let count=0;
  globalThis.fetch=async()=>{count++;return Response.json({success:false,message:'Provider rejected key'},{status:401});};
  await assert.rejects(()=>scriptApi.generate({title:'Topic'} as any,{niche:'history'} as any,{} as any),/Provider rejected key/); assert.equal(count,1);assert.equal(local.getItem('nurauto_access_token'),jwt('real-user'));
});
test('new history and horror styles are realistic, with custom styles preserved',()=>{
  assert.match(defaultFlowStyleForNiche('history'),/Photorealistic historical documentary/);
  assert.match(defaultFlowStyleForNiche('horror'),/photorealistic/i);
  assert.equal(isDefaultFlowStyle('custom watercolor'),false); assert.equal(isDefaultFlowStyle(defaultFlowStyleForNiche('history')),true);
});

test('MCP sample shape is accepted by analysis and ideas validators with sampling limitations intact',async()=>{
  const {AIAnalysisSchema}=await import('../../backend/src/modules/ai/ai.types');
  const {VideoIdeaSchema}=await import('../../backend/src/modules/video-ideas/video-ideas.types');
  const video={videoId:'v',title:'Ancient city',description:'',publishedAt:'2026-01-01',channelId:'c',channelTitle:'Channel',viewCount:50,likeCount:5,commentCount:1,duration:'PT1M',thumbnail:''};
  const research={niche:'Uncover History',language:'en',videoCount:1,averageViews:50,averageLikes:5,averageComments:1,keywords:[],titlePatterns:[],competitors:[{channelId:'c',channelName:'Channel',latestVideos:[],mostViewedVideos:[video],averageViews:50,totalVideos:1,uploadFrequency:'unknown'}],videos:[video],generatedAt:'2026-01-02',sampling:{days:30,publishedAfter:'2025-12-02',publishedBefore:'2026-01-02',channelCount:1}};
  const parsed=AIAnalysisSchema.parse({research}); assert.deepEqual(parsed.research.sampling,research.sampling);
  assert.equal(VideoIdeaSchema.safeParse({research,analysis:{}}).success,true);
});

test('remembered real login does not become a guest after a failed refresh or token removal',async()=>{
  const local=setup(jwt('real-user'));
  const {rememberAuthIdentity,hadRealLogin,clearAccessToken,clearAuthIdentity}=await import('../src/lib/security');
  rememberAuthIdentity(jwt('real-user')); clearAccessToken(); assert.equal(hadRealLogin(),true); assert.equal(local.getItem('nurauto_last_auth_kind'),'user');
  clearAuthIdentity(); assert.equal(hadRealLogin(),false);
  rememberAuthIdentity(jwt('guest-user')); assert.equal(hadRealLogin(),false);
});

test('switching a guest to a non-persistent account removes only the stale local auth token',async()=>{
  const local=setup('old-guest');const {setAccessToken,getAccessToken}=await import('../src/lib/security');
  local.setItem('user-projects-test','keep');
  setAccessToken('new-personal-token',false);
  assert.equal(getAccessToken(),'new-personal-token');
  assert.equal(local.getItem('nurauto_access_token'),null);
  assert.equal(local.getItem('user-projects-test'),'keep');
});
