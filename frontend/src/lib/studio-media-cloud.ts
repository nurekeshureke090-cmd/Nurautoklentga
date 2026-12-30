import {getAccessToken} from '@/lib/security';
import {authApi} from '@/lib/api';
import {packStudio,unpackStudio} from './studio-media-pack';
import type {StudioWork,StudioWorkSummary} from './unified-studio';
type Kind='work'|'mp4';
type Manifest={id:string;kind:Kind;revision:number;groups:string[][];label:string;images:number;updatedAt:number;fileName?:string;sizeBytes?:number};
async function request<T>(query='',body?:unknown,allowRetry=true):Promise<T>{
 const token=getAccessToken();if(!token)throw new Error('Bulut media uchun shaxsiy Google hisobiga kiring.');
 const response=await fetch('/api/studio-media'+query,{method:body===undefined?'GET':'POST',cache:'no-store',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(45_000)});
 if(response.status===401&&allowRetry){await authApi.getMe();return request<T>(query,body,false);}
 const result=await response.json().catch(()=>null);
 if(!response.ok)throw new Error(result?.error||'Bulut media saqlanmadi.');
 return result as T;
}
export async function listCloudStudioWorks():Promise<StudioWorkSummary[]>{return (await request<{works:StudioWorkSummary[]}>()).works;}
async function save(id:string,kind:Kind,revision:number,value:unknown,label:string,images:number,extra?:{fileName:string;sizeBytes:number},progress?:(msg:string)=>void){
 const {groups,chunks}=await packStudio(value),scope={id,kind};
 const {missing}=await request<{missing:string[]}>('',{...scope,op:'missing',hashes:[...chunks.keys()],sizes:Array.from(chunks.values(),v=>new Blob([v]).size)});
 if(!Array.isArray(missing)||missing.some(h=>!chunks.has(h)))throw new Error('Bulut javobi noto‘g‘ri.');
 let done=0;
 for(let i=0;i<missing.length;i+=3)await Promise.all(missing.slice(i,i+3).map(async hash=>{await request('',{...scope,op:'put',hash,data:chunks.get(hash)});progress?.('Bulut media: '+(++done)+'/'+missing.length);}));
 await request('',{...scope,op:'commit',groups,revision,label:label.slice(0,500),images,...extra});
}
async function load<T>(id:string,kind:Kind):Promise<{manifest:Manifest;value:T}>{
 const q='?id='+encodeURIComponent(id)+'&kind='+kind,{manifest}=await request<{manifest:Manifest}>(q);
 const value=await unpackStudio<T>(manifest.groups,async hash=>(await request<{data:string}>(q+'&hash='+hash)).data);
 return {manifest,value};
}
export const saveCloudStudioWork=(work:StudioWork,progress?:(msg:string)=>void)=>save(work.id,'work',work.updatedAt,work,work.script?.title??work.idea?.title??work.niche,work.image?.totalImages??0,undefined,progress);
export async function loadCloudStudioWork(id:string):Promise<StudioWork>{const {value}=await load<StudioWork>(id,'work');if(value.id!==id||!Array.isArray(value.audioParts)||!Array.isArray(value.media))throw new Error('Bulut ishining formati noto‘g‘ri.');return value;}
export async function saveCloudStudioVideo(id:string,revision:number,blob:Blob,fileName:string,progress?:(msg:string)=>void){
 const bytes=new Uint8Array(await blob.arrayBuffer()),parts:string[]=[];
 for(let i=0;i<bytes.length;i+=24_576)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24_576))));
 await save(id,'mp4',revision,parts.join(''),fileName,0,{fileName,sizeBytes:blob.size},progress);
}
export async function loadCloudStudioVideo(id:string){const {manifest,value}=await load<string>(id,'mp4');if(typeof value!=='string'||!manifest.fileName||!manifest.sizeBytes)throw new Error('Bulut videosi noto‘g‘ri.');
 const parts:Uint8Array<ArrayBuffer>[]=[];for(let i=0;i<value.length;i+=32768)parts.push(Uint8Array.from(atob(value.slice(i,i+32768)),c=>c.charCodeAt(0)));const blob=new Blob(parts,{type:'video/mp4'});if(blob.size!==manifest.sizeBytes)throw new Error('MP4 hajmi mos kelmadi.');return {blob,fileName:manifest.fileName,revision:manifest.revision};}

export async function compactCloudMedia(signal:AbortSignal,report:(s:string)=>void){
 let bytes=0,parts=0;
 for(let batch=0;batch<1000;batch++){
  if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  const next=await request<{converted:number;saved:number;done:boolean}>('',{op:'compact'});
  bytes+=next.saved;parts+=next.converted;
  report((next.done?'Complete':'Optimizing')+' · '+parts+' chunks · '+(bytes/1048576).toFixed(2)+' MiB saved');
  if(next.done)return;
  if(!next.converted)throw Error('Storage changed. Try again.');
 }
 throw Error('Batch limit reached. Resume optimization.');
}
