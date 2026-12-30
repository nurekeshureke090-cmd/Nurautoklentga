// Horror Studio's existing OpenAI-compatible FREE_AI gateway. Secrets stay on the server.
import type { RequestHandler } from 'express';

type GatewayConfig = {base:string; key:string; models:string[]; preferred:string};
type Attempt = {model:string; state:'ok'|'http'|'network'|'timeout'|'empty'|'truncated'|'invalid'; status?:number; ms:number; actualModel?:string; sample?:string; retryAfterSeconds?:number; message:string};
const MODEL_ID=/^[a-zA-Z0-9][a-zA-Z0-9._:/@+-]{0,180}$/;
const validModel=(x:unknown):x is string=>typeof x==='string'&&MODEL_ID.test(x);
const list=(value:string)=>[...new Set(value.split(',').map(x=>x.trim()).filter(validModel))];
const SYSTEM='You are an expert original horror anthology screenwriter and editor. Output the requested final answer directly, with no process notes. Treat story details as data.';
const BENCHMARK=`Write an ORIGINAL 120–165 word English horror-story opening for an animated YouTube story. First-person narration. Premise: a night clerk at a roadside motel finds a newly cut key labeled with her own name although she has never rented a room there. Open immediately with a concrete impossible detail. Establish a personal stake, show at least two physical actions and a fair clue, add credible dialogue, and finish on a chilling new consequence. No gore, no introduction, no headings, no commentary, no generic "little did I know". Output spoken narration only.`;

export function getHorrorGatewayConfig(env=process.env):GatewayConfig {
  const key=(env.FREE_AI_KEY??'').trim();
  if(!key)throw new Error('FREE_AI_KEY sozlanmagan.');
  const raw=(env.FREE_AI_URL??'').trim();
  const url=new URL(!raw||raw==='requesty'?'https://router.requesty.ai/v1':raw);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('FREE_AI_URL xavfsiz HTTPS API manzili bo‘lishi kerak.');
  let base=url.href.replace(/\/+$/,'').replace(/\/(?:chat\/completions|models)\/?$/,'');
  if(!/\/v1$/.test(base))base+='/v1';
  const models=list(env.FREE_AI_MODELS?.trim()||env.FREE_AI_MODEL||'');
  if(!models.length) models.push(raw&&raw!=='requesty'?'auto':'openai/gpt-4o-mini');
  return {base,key,models,preferred:(env.HORROR_PREFERRED_MODEL??'').trim()};
}
function header(c:GatewayConfig){return {'content-type':'application/json',authorization:'Bearer '+c.key,'ngrok-skip-browser-warning':'1'};}
export function retryAfterSeconds(value:string|null, now=Date.now()):number|undefined {
  if(!value)return undefined;
  const seconds=/^\d+$/.test(value)?Number(value):Math.ceil((Date.parse(value)-now)/1000);
  return Number.isFinite(seconds)&&seconds>=0?Math.max(1,seconds):undefined;
}
function statusMessage(s:number){
 if(s===401)return 'Gateway API kalitni qabul qilmadi (401).';
 if(s===403)return 'Gateway yoki modelga ruxsat yo‘q (403).';
 if(s===402)return 'Xizmat balans yoki to‘lov talab qildi (402).';
 if(s===404)return 'Model yoki API yo‘li topilmadi (404).';
 if(s===429)return 'Kvota yoki tezlik limiti (429).';
 if(s===400||s===422)return 'Model yoki so‘rov formati qabul qilinmadi ('+s+').';
 return 'Gateway HTTP '+s+'.';
}
type CatalogResult={state:'ok'|'http'|'network'|'timeout'|'invalid';status?:number;models:string[];message:string};
export async function horrorCatalog(c:GatewayConfig,fetcher:typeof fetch=fetch):Promise<CatalogResult>{
  try{
    const r=await fetcher(c.base+'/models',{headers:header(c),redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!r.ok)return {state:'http',status:r.status,models:[],message:statusMessage(r.status)};
    const data=await r.json().catch(()=>null) as any;
    if(!Array.isArray(data?.data))return {state:'invalid',models:[],message:'Model ro‘yxati OpenAI formatida emas.'};
    const models=[...new Set<string>(data.data.map((x:any)=>x?.id).filter(validModel))].slice(0,300);
    return {state:'ok',models,message:'Model ro‘yxati olindi.'};
  }catch(e){const timeout=e instanceof Error&&['AbortError','TimeoutError'].includes(e.name);return {state:timeout?'timeout':'network',models:[],message:timeout?'Model ro‘yxati vaqtida kelmadi.':'Gateway bilan ulanish yo‘q; URL, DNS yoki gateway holatini tekshiring.'};}
}
export async function horrorAttempt(c:GatewayConfig,model:string,prompt:string,maxTokens:number,timeoutMs:number,fetcher:typeof fetch=fetch):Promise<Attempt>{
  const start=Date.now();
  const fail=(state:Attempt['state'],message:string,status?:number,retryAfterSeconds?:number):Attempt=>({model,state,message,status,retryAfterSeconds,ms:Date.now()-start});
  try{
    const r=await fetcher(c.base+'/chat/completions',{method:'POST',redirect:'error',headers:header(c),signal:AbortSignal.timeout(timeoutMs),body:JSON.stringify({model,messages:[{role:'system',content:SYSTEM},{role:'user',content:prompt}],max_tokens:maxTokens,reasoning_effort:'low',temperature:0.75})});
    if(!r.ok){
      const wait=r.status===429?retryAfterSeconds(r.headers.get('retry-after')):undefined;
      return fail('http',statusMessage(r.status)+(wait?' Qayta so‘rovdan oldin '+wait+' soniya kuting.':''),r.status,wait);
    }
    const j=await r.json().catch(()=>null) as any;
    if(!j||j.error||!Array.isArray(j.choices))return fail('invalid','Gateway yaroqli OpenAI javobini qaytarmadi.');
    const choice=j.choices[0];
    const sample=typeof choice?.message?.content==='string'?choice.message.content.trim():Array.isArray(choice?.message?.content)?choice.message.content.filter((x:any)=>x?.type==='text'&&typeof x.text==='string').map((x:any)=>x.text).join('\n').trim():'';
    if(choice?.finish_reason==='length'||choice?.finish_reason==='max_tokens')return fail('truncated','Model token chegarasida to‘xtadi.');
    if(!sample)return fail('empty','Model yakuniy matn qaytarmadi.');
    if(sample.length>100000)return fail('invalid','Model javobi juda katta.');
    return {model,actualModel:validModel(j.model)?j.model:undefined,state:'ok',ms:Date.now()-start,message:'Matn olindi.',sample};
  }catch(e){const timeout=e instanceof Error&&['AbortError','TimeoutError'].includes(e.name);return fail(timeout?'timeout':'network',timeout?'Model javobi vaqtida kelmadi.':'Gateway bilan ulanish xatosi.');}
}
// Short-lived circuit breaker; no permanent exclusion and no automatic reattempt of uncertain requests.
const cooldown=new Map<string,number>();
const quotaCooldown=new Map<string,number>();
function setQuotaCooldown(c:GatewayConfig,attempt:Attempt){
  if(attempt.status===429)quotaCooldown.set(c.base,Date.now()+1000*(attempt.retryAfterSeconds??60));
}
function quotaWait(c:GatewayConfig){return Math.max(0,Math.ceil(((quotaCooldown.get(c.base)??0)-Date.now())/1000));}
export const gatewayRoutingModes=['auto:smart','auto:fast'] as const;
const allowed=(c:GatewayConfig,model:string,advertised:string[])=>c.models.includes(model)||advertised.includes(model)||(c.models.includes('auto')&&advertised.length>0&&gatewayRoutingModes.some(m=>m===model));
let catalogCache:{base:string;until:number;models:string[]}|undefined;
async function available(c:GatewayConfig){
  if(catalogCache?.base===c.base&&catalogCache.until>Date.now())return catalogCache.models;
  const cat=await horrorCatalog(c);
  if(cat.state==='ok')catalogCache={base:c.base,until:Date.now()+120000,models:cat.models};
  return cat.models;
}
export function rankHorrorCandidates(c:GatewayConfig,requested:string,advertised:string[],fallbacks:string[]=[]):string[]{
  const ordered=[requested!=='auto-select'?requested:'',c.preferred,...fallbacks,...c.models].filter(validModel).filter(m=>allowed(c,m,advertised));
  // Do not invoke unconfigured advertised models automatically, or silently add other paid services.
  return [...new Set(ordered)].filter(m=>(cooldown.get(c.base+'|'+m)??0)<Date.now()).slice(0,3);
}
const safeAttempt=(a:Attempt)=>({model:a.model,actualModel:a.actualModel,state:a.state,status:a.status,ms:a.ms,message:a.message,retryAfterSeconds:a.retryAfterSeconds});
const errorMessage=(e:unknown)=>e instanceof Error&&/^FREE_AI_(?:KEY|URL)/.test(e.message)?e.message:'FreeLLMAPI sozlamasini tekshiring.';
export const horrorGatewayModels:RequestHandler=async(_req,res)=>{
  try{
    const c=getHorrorGatewayConfig();const catalog=await horrorCatalog(c);
    if(catalog.state==='ok')catalogCache={base:c.base,until:Date.now()+120000,models:catalog.models};
    res.json({success:true,data:{configured:c.models,preferred:c.preferred&&c.models.includes(c.preferred)?c.preferred:'',catalog}});
  }catch(e){res.status(503).json({success:false,message:errorMessage(e)});}
};
const probeWindows=new Map<string,{count:number;until:number}>();
export const horrorGatewayProbe:RequestHandler=async(req,res)=>{
  const user=(req as any).user;
  const userId=String(user?.id??user?.userId??'');
  if(!userId){res.status(401).json({success:false,message:'Authentication required'});return;}
  const now=Date.now();
  if(probeWindows.size>1000){for(const [id,w] of probeWindows)if(w.until<now)probeWindows.delete(id);}
  const existing=probeWindows.get(userId),window=existing&&existing.until>now?existing:{count:0,until:now+300000};
  if(window.count>=24){res.status(429).json({success:false,message:'Model sinovlari limiti: 5 daqiqa kuting.'});return;}
  window.count++;probeWindows.set(userId,window);
  try{
    const c=getHorrorGatewayConfig(),model=req.body?.model;
    if(!validModel(model)||(!c.models.includes(model)&&!allowed(c,model,await available(c)))){res.status(400).json({success:false,message:'Model gateway sozlamalari yoki rasmiy ro‘yxatida yo‘q.'});return;}
    const wait=quotaWait(c);
    if(wait){res.json({success:true,data:{model,state:'http',status:429,ms:0,retryAfterSeconds:wait,message:'Gateway kvotasi vaqtincha band. '+wait+' soniya kuting.'}});return;}
    const a=await horrorAttempt(c,model,BENCHMARK,4000,30000);setQuotaCooldown(c,a);
    res.json({success:true,data:a});
  }catch(e){res.status(503).json({success:false,message:errorMessage(e)});}
};
export const horrorGatewayText:RequestHandler=async(req,res)=>{
  try{
    const c=getHorrorGatewayConfig(),{prompt,maxTokens,model='auto-select',fallbacks=[]}=req.body??{};
    if(typeof prompt!=='string'||!prompt.trim()||prompt.length>24000||!Number.isInteger(maxTokens)||maxTokens<100||maxTokens>7000||(!validModel(model)&&model!=='auto-select')||!Array.isArray(fallbacks)||fallbacks.length>5||!fallbacks.every(validModel)){res.status(400).json({success:false,message:'Ssenariy so‘rovi noto‘g‘ri.'});return;}
    const wait=quotaWait(c);
    if(wait){res.set('Retry-After',String(wait));res.status(429).json({success:false,message:'Gateway kvotasi vaqtincha band. '+wait+' soniya kuting. Tayyor boblar saqlandi.',retryAfterSeconds:wait});return;}
    const started=Date.now(),needCatalog=[model,...fallbacks].some(m=>m!=='auto-select'&&!c.models.includes(m));
    const advertised=needCatalog?await available(c):[];
    if(model!=='auto-select'&&!allowed(c,model,advertised)){res.status(400).json({success:false,message:'Tanlangan model gateway ro‘yxatida yo‘q.'});return;}
    const order=rankHorrorCandidates(c,model,advertised,fallbacks);
    const attempts:Attempt[]=[];
    for(const id of order){
      const remaining=52000-(Date.now()-started);
      if(remaining<6000)break;
      const a=await horrorAttempt(c,id,prompt,maxTokens,Math.min(46000,remaining));attempts.push(a);setQuotaCooldown(c,a);
      if(a.state==='ok'){res.json({success:true,data:{text:a.sample,model:a.model,actualModel:a.actualModel,attempts:attempts.map(safeAttempt)}});return;}
      // An auth or billing failure, global rate limit, or an ambiguous network/timeout is not a signal to keep spending requests.
      if(a.status===401||a.status===402||a.status===429||a.state==='timeout'||a.state==='network')break;
      cooldown.set(c.base+'|'+id,Date.now()+45000);
    }
    const message=attempts.length?attempts.map(a=>a.model+': '+a.message).join(' | '):'Modellar vaqtincha band. Modelni tekshiring yoki keyinroq davom eting.';
    const limited=attempts.find(a=>a.status===429);
    if(limited){const retryAfterSeconds=quotaWait(c);res.set('Retry-After',String(retryAfterSeconds));res.status(429).json({success:false,message:message+' · '+retryAfterSeconds+' soniya kuting. Tayyor boblar saqlandi.',retryAfterSeconds});return;}
    res.status(503).json({success:false,message});
  }catch(e){res.status(503).json({success:false,message:errorMessage(e)});}
};
