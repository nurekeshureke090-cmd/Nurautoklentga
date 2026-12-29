/** Bounded text chunks, per-asset deduplication. No credentials or settings are added. */
export const STUDIO_CHUNK_SIZE = 480_000;
export const STUDIO_MAX_CHUNKS = 360;
export type PackedStudio = { groups: string[][]; chunks: Map<string,string> };
export async function studioHash(s:string):Promise<string>{
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function packStudio(value:unknown):Promise<PackedStudio>{
  const assets:string[]=[];const known=new Map<string,number>();
  const body=JSON.stringify(value,(_key,v:unknown)=>{
    if(typeof v==='string' && v.length>16_384){
      let index=known.get(v);if(index===undefined){index=assets.length;assets.push(v);known.set(v,index);}
      return {'$nurautoAsset':index};
    }
    return v;
  });
  if(typeof body!=='string')throw new Error('Loyiha formati noto‘g‘ri.');
  const chunks=new Map<string,string>(),groups:string[][]=[];
  for(const item of [body,...assets]){
    const group:string[]=[];
    for(let start=0;start<item.length;){
      let end=Math.min(start+STUDIO_CHUNK_SIZE,item.length);
      if(end<item.length && /[\uD800-\uDBFF]/.test(item[end-1]!))end--;
      const part=item.slice(start,end),key=await studioHash(part);
      chunks.set(key,part);group.push(key);start=end;
    }
    if(!group.length)throw new Error('Bo‘sh media qismi.');
    groups.push(group);
  }
  if(groups.flat().length>STUDIO_MAX_CHUNKS)throw new Error('Bulut loyihasi hajmi cheklovdan katta (taxminan 165 MB). Avval media fayllarini alohida yuklab oling.');
  return {groups,chunks};
}
export async function unpackStudio<T>(groups:string[][],read:(hash:string)=>Promise<string>):Promise<T>{
  if(!Array.isArray(groups)||!groups.length||groups.flat().length>STUDIO_MAX_CHUNKS||groups.some(g=>!Array.isArray(g)||!g.length||g.some(h=>!/^[a-f0-9]{64}$/.test(h))))throw new Error('Bulut formati noto‘g‘ri.');
  const cache=new Map<string,string>();const values:string[]=[];
  for(const group of groups){const parts:string[]=[];
    for(const key of group){let part=cache.get(key);if(part===undefined){part=await read(key);if(await studioHash(part)!==key)throw new Error('Bulut media tekshiruvi muvaffaqiyatsiz.');cache.set(key,part);}parts.push(part);}
    values.push(parts.join(''));
  }
  return JSON.parse(values[0]!,(_k,v:unknown)=>{
    if(v && typeof v==='object' && Object.keys(v).length===1 && '$nurautoAsset' in v){const i=(v as {'$nurautoAsset':unknown}).$nurautoAsset;if(!Number.isInteger(i)||Number(i)<0||Number(i)>=values.length-1)throw new Error('Media manzili noto‘g‘ri.');return values[Number(i)+1];}
    return v;
  }) as T;
}
