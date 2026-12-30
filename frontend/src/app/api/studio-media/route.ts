import type {Binary} from 'mongodb';
import {readMedia,storeMedia} from '@/server/cloud-backup/media-storage';
import {createHash} from 'node:crypto';
import {cloudOwner,sealCloudData,openCloudData} from '@/server/cloud-backup/security';
import {sharedDatabase} from '@/server/cloud-backup/mongo';
import {STUDIO_CHUNK_SIZE,STUDIO_MAX_CHUNKS} from '@/lib/studio-media-pack';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers});
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);
const validHash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
type Kind='work'|'mp4';
type Manifest={owner:string;id:string;kind:Kind;revision:number;groups:string[][];label:string;images:number;updatedAt:number;fileName?:string;sizeBytes?:number};
type Chunk={owner:string;id:string;kind:Kind;hash:string;data:string|Binary;size:number;usedAt:Date};
function sameOrigin(req:Request){try{const a=new URL(req.headers.get('origin')??'');return ['http:','https:'].includes(a.protocol)&&a.host.toLowerCase()===req.headers.get('host')?.toLowerCase();}catch{return false;}}
let init:Promise<unknown>|undefined;
async function collections(){const db=await sharedDatabase(),manifests=db.collection<Manifest>('studio_media_manifests'),chunks=db.collection<Chunk>('studio_media_chunks');
 if(!init)init=Promise.all([manifests.createIndex({owner:1,id:1,kind:1},{unique:true}),chunks.createIndex({owner:1,id:1,kind:1,hash:1},{unique:true})]).catch(e=>{init=undefined;throw e;});await init;return {manifests,chunks};}
function error(e:unknown){
 if(e instanceof Error && /over (?:your |the )?(?:data |storage |space )?quota|space quota|exceeded (?:the )?storage limit/i.test(e.message))
   return reply({error:'Bulut xotirasi to‘lgan. MP4 faylni qurilmangizga saqlang.'},507);
 const code=e instanceof Error?e.message:'';return reply({error:code==='AUTH_REQUIRED'?'Shaxsiy Google hisobiga kiring.':code==='MONGO_NOT_CONFIGURED'||code==='CLOUD_KEY_REQUIRED'?'Bulut media xotirasi sozlanmagan.':'Bulut media xotirasida xatolik. Mahalliy ma’lumot o‘zgartirilmadi.'},code==='AUTH_REQUIRED'?401:503);}
export async function GET(req:Request){try{
 const owner=cloudOwner(req.headers.get('authorization')),q=new URL(req.url).searchParams;
 const {manifests,chunks}=await collections(),id=q.get('id'),kind=q.get('kind')??'work';
 if(!id){const works=await manifests.find({owner,kind:'work'},{projection:{_id:0,id:1,updatedAt:1,label:1,images:1}}).sort({updatedAt:-1}).limit(100).toArray();return reply({works});}
 if(!validId(id)||(kind!=='work'&&kind!=='mp4'))return reply({error:'ID noto‘g‘ri.'},400);
 const manifest=await manifests.findOne({owner,id,kind},{projection:{_id:0,owner:0}});
 if(!manifest)return reply({error:'Bulut loyihasi topilmadi.'},404);
 const hash=q.get('hash');if(hash!==null){if(!validHash(hash)||!manifest.groups.some(g=>g.includes(hash)))return reply({error:'Media topilmadi.'},404);
 const chunk=await chunks.findOne({owner,id,kind,hash});if(!chunk)return reply({error:'Media bo‘lagi topilmadi.'},404);
 return reply({data:openCloudData(owner,readMedia(chunk.data))});}
 return reply({manifest});
 }catch(e){return error(e);}}
const full=()=>reply({error:'Media uchun bulut limiti tugadi. Faylni qurilmangizga saqlang.'},507);
async function fits(bytes:number){
 const budget=Number(process.env.STUDIO_DB_LIMIT_MB || 480);
 if(!Number.isFinite(budget)||budget<1)return false;
 const stats=await (await sharedDatabase()).command({dbStats:1});
 return stats.dataSize+stats.indexSize+bytes<budget*1024*1024;
}
export async function POST(req:Request){if(!sameOrigin(req))return reply({error:'So‘rov manbasi noto‘g‘ri.'},403);try{
 const owner=cloudOwner(req.headers.get('authorization')),declared=Number(req.headers.get('content-length')||0);
 if(declared>2_100_000)return reply({error:'So‘rov juda katta.'},413);
 const bytes=await req.arrayBuffer();if(bytes.byteLength>2_100_000)return reply({error:'So‘rov juda katta.'},413);
 let body:any;try{body=JSON.parse(Buffer.from(bytes).toString('utf8'));}catch{return reply({error:'Format noto‘g‘ri.'},400);}
 if(body?.op==='compact'){
  // Only the signed-in owner's media. Never remove a document or modify a manifest.
  const chunks=(await sharedDatabase()).collection<Chunk>('studio_media_chunks');
  const rows=await chunks.find({owner,data:{$type:'string'}}).limit(10).toArray();
  let saved=0,converted=0;
  for(const row of rows){
   if(typeof row.data!=='string')continue;
   const binary=storeMedia(row.data);
   const plain=openCloudData(owner,readMedia(binary));
   if(createHash('sha256').update(plain,'utf8').digest('hex')!==row.hash)throw Error('INVALID_MEDIA');
   const change=await chunks.updateOne({_id:row._id,owner,hash:row.hash,data:row.data},{$set:{data:binary}},{writeConcern:{w:'majority'}});
   if(change.modifiedCount){saved+=row.data.length-binary.length();converted++;}
  }
  return reply({converted,saved,done:rows.length<10});
 }
 const {id,kind,op}=body??{};if(!validId(id)||(kind!=='work'&&kind!=='mp4'))return reply({error:'ID noto‘g‘ri.'},400);
 const {manifests,chunks}=await collections(),scope={owner,id,kind:kind as Kind};
 if(op==='missing'){const hashes=body.hashes;if(!Array.isArray(hashes)||hashes.length>STUDIO_MAX_CHUNKS||!hashes.every(validHash))return reply({error:'Media ro‘yxati noto‘g‘ri.'},400);
 const found=await chunks.find({...scope,hash:{$in:hashes}},{projection:{_id:0,hash:1}}).toArray();const have=new Set(found.map(x=>x.hash));const missing=hashes.filter(h=>!have.has(h));
 if(missing.length&&Array.isArray(body.sizes)&&body.sizes.length===hashes.length&&body.sizes.every((n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0)){
  const required=hashes.reduce((n:number,h:string,i:number)=>n+(have.has(h)?0:body.sizes[i]+1024),0);
  if(!(await fits(required)))return full();
 }
 if(have.size)await chunks.updateMany({...scope,hash:{$in:[...have]}},{$set:{usedAt:new Date()}});return reply({missing:hashes.filter(h=>!have.has(h))});}
 if(op==='put'){const {hash,data}=body;
 if(!validHash(hash)||typeof data!=='string'||!data.length||data.length>STUDIO_CHUNK_SIZE||createHash('sha256').update(data,'utf8').digest('hex')!==hash)return reply({error:'Media bo‘lagi noto‘g‘ri.'},400);
 const old=await chunks.findOne({...scope,hash},{projection:{_id:1}});
 if(!old && await chunks.countDocuments(scope)>=STUDIO_MAX_CHUNKS*2)return reply({error:'Bulut media hajmi chegarasiga yetdi.'},413);
 if(!old && !(await fits(Buffer.byteLength(data,'utf8')+1024)))return full();
 await chunks.updateOne({...scope,hash},{$setOnInsert:{...scope,hash,data:storeMedia(sealCloudData(owner,data)),size:Buffer.byteLength(data,'utf8')},$set:{usedAt:new Date()}},{upsert:true});return reply({ok:true});}
 if(op==='commit'){const {groups,revision,label,images,fileName,sizeBytes}=body;
 if(!Array.isArray(groups)||!groups.length||groups.length>STUDIO_MAX_CHUNKS||groups.some(g=>!Array.isArray(g)||!g.length||g.length>STUDIO_MAX_CHUNKS||!g.every(validHash))||groups.flat().length>STUDIO_MAX_CHUNKS||!Number.isSafeInteger(revision)||revision<1||typeof label!=='string'||label.length>500||!Number.isSafeInteger(images)||images<0||images>1000)return reply({error:'Loyiha formati noto‘g‘ri.'},400);
 if(kind==='mp4'&&(typeof fileName!=='string'||!/^.{1,140}\.mp4$/i.test(fileName)||!Number.isSafeInteger(sizeBytes)||sizeBytes<1))return reply({error:'Video formati noto‘g‘ri.'},400);
 const keys=[...new Set<string>(groups.flat())],found=await chunks.find({...scope,hash:{$in:keys}},{projection:{_id:0,hash:1,size:1}}).toArray();if(found.length!==keys.length)return reply({error:'Barcha media bo‘laklari saqlanmagan.'},409);
 if(found.reduce((n,v)=>n+v.size,0)>175_000_000)return reply({error:'Media hajmi chegaradan katta.'},413);
 const record:Manifest={...scope,revision,groups,label,images,updatedAt:revision,...(kind==='mp4'?{fileName,sizeBytes}:{})};
 const prev=await manifests.findOne(scope,{projection:{_id:0,revision:1}});
 if(prev&&prev.revision>revision)return reply({error:'Yangiroq nusxa mavjud. Sahifani qayta oching.'},409);
 try{const result=await manifests.updateOne({...scope,...(prev?{revision:prev.revision}:{revision:{$exists:false}})},{$set:record},{upsert:!prev});if(!result.matchedCount&&!result.upsertedCount)return reply({error:'Nusxa boshqa oynada o‘zgargan.'},409);}catch(e){if((e as {code?:number}).code===11000)return reply({error:'Nusxa boshqa oynada o‘zgargan.'},409);throw e;}
 // Never delete recently staged data; old chunks can be reclaimed only after the committed manifest exists.
 await chunks.updateMany({...scope,hash:{$in:keys}},{$set:{usedAt:new Date()}});
 // Clean only old unreferenced chunks; recently staged concurrent writes are untouched.
 await chunks.deleteMany({...scope,hash:{$nin:keys},usedAt:{$lt:new Date(Date.now()-24*60*60*1000)}}).catch(()=>{});
 return reply({ok:true});}
 return reply({error:'Noma’lum amal.'},400);
 }catch(e){return error(e);}}
