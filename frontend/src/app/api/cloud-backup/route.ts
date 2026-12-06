import { randomUUID } from 'node:crypto';
import { cloudOwner, sealCloudData, openCloudData } from '@/server/cloud-backup/security';
import { backupCollection } from '@/server/cloud-backup/mongo';
import { sanitizeCloudSnapshot } from '@/lib/cloud-backup-data';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
function sameOrigin(req:Request):boolean {
  try {const origin=new URL(req.headers.get('origin') ?? '');const proto=req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();return origin.host.toLowerCase()===req.headers.get('host')?.toLowerCase() && ['http:','https:'].includes(origin.protocol) && (!proto || `${proto}:`===origin.protocol);} catch {return false;}
}
function errorResponse(error:unknown) {
  const code=error instanceof Error ? error.message : '';
  if(code==='AUTH_REQUIRED') return reply({error:'Bulut nusxasi uchun shaxsiy Google hisobingiz bilan saytga kiring. Mehmon hisobi ishlamaydi.'},401);
  if(code==='MONGO_NOT_CONFIGURED' || code==='CLOUD_KEY_REQUIRED') return reply({error:'MongoDB yoki shifrlash kaliti serverda hali sozlanmagan.'},503);
  return reply({error:'Bulut xotirasiga ulanib bo‘lmadi yoki nusxa o‘qilmadi. Mahalliy ma’lumotlar o‘zgartirilmadi.'},503);
}
export async function GET(req:Request) {
  try {
    const owner=cloudOwner(req.headers.get('authorization'));const collection=await backupCollection();
    const id=new URL(req.url).searchParams.get('id');
    if(id!==null) {
      if(!/^[0-9a-f-]{36}$/.test(id)) return reply({error:'Nusxa ID noto‘g‘ri.'},400);
      const item=await collection.findOne({owner,backupId:id});if(!item)return reply({error:'Nusxa topilmadi.'},404);
      const snapshot=sanitizeCloudSnapshot(JSON.parse(openCloudData(owner,item.data)));
      return reply({snapshot,createdAt:item.createdAt});
    }
    const items=await collection.find({owner},{projection:{_id:0,backupId:1,createdAt:1}}).sort({createdAt:-1,backupId:-1}).limit(20).toArray();
    return reply({backups:items});
  } catch(e) {return errorResponse(e);}
}
export async function POST(req:Request) {
  if(!sameOrigin(req)) return reply({error:'So‘rov manbasi noto‘g‘ri.'},403);
  try {
    const owner=cloudOwner(req.headers.get('authorization'));
    const declared=Number(req.headers.get('content-length') || '0');if(declared>1_000_000) return reply({error:'Nusxa juda katta (1 MB).'},413);
    const bytes=await req.arrayBuffer();if(bytes.byteLength>1_000_000) return reply({error:'Nusxa juda katta (1 MB).'},413);
    let snapshot;try {snapshot=sanitizeCloudSnapshot(JSON.parse(Buffer.from(bytes).toString('utf8')));} catch {return reply({error:'Nusxa formati noto‘g‘ri yoki juda katta.'},400);}
    const data=sealCloudData(owner,JSON.stringify(snapshot));const collection=await backupCollection();
    const backupId=randomUUID(),createdAt=new Date();
    await collection.insertOne({owner,backupId,createdAt,data});
    return reply({backupId,createdAt},201);
  } catch(e) {return errorResponse(e);}
}
