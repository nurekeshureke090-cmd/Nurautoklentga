/** Separate experimental draft store; never touches existing Studio projects. */
export interface DocumentaryDraft {
  topic?: string; script?: string; language?: 'en' | 'uz'; mode?: 'general' | 'history';
  revision?:string; scriptRequestId?:string; scriptPending?: boolean; voicePending?: boolean; hookPending?: boolean;
  voiceChunks?: Array<{id:string; bytes:Uint8Array; mimeType:string}>; hook?: Blob;
}
type Guard={script?:string;requestId?:string;revision?:string};
const DB='nurauto-documentary2d'; const STORE='drafts'; const KEY='current';
function open(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE);};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('2D loyiha xotirasi band.'));});
}
export async function readDraft(): Promise<DocumentaryDraft> {
  const db=await open();try {return await new Promise((resolve,reject)=>{const r=db.transaction(STORE,'readonly').objectStore(STORE).get(KEY);r.onsuccess=()=>resolve((r.result as DocumentaryDraft | undefined) ?? {});r.onerror=()=>reject(r.error);});}finally{db.close();}
}
function archiveKey() {return `archive:${Date.now()}:${Math.random().toString(36).slice(2)}`;}
/** Atomic merge and optional compare-and-swap: old async jobs cannot overwrite a newer script. */
export async function patchDraft(patch:Partial<DocumentaryDraft>, guard:Guard={}, archive=false):Promise<void> {
  const db=await open();try {await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(STORE,'readwrite');const st=tx.objectStore(STORE);let reason:Error|undefined;const get=st.get(KEY);
    get.onsuccess=()=>{const current=(get.result as DocumentaryDraft | undefined) ?? {};
      if((guard.script!==undefined && current.script!==guard.script) || (guard.requestId!==undefined && current.scriptRequestId!==guard.requestId) || (guard.revision!==undefined && current.revision!==guard.revision)){reason=new Error('Loyiha boshqa oynada o‘zgartirilgan; eski natija ustiga yozilmadi.');tx.abort();return;}
      if(archive && current.script)st.put({...current,scriptPending:false,scriptRequestId:undefined},archiveKey());
      st.put({...current,...patch},KEY);
    };
    tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(reason ?? tx.error ?? new Error('2D loyiha saqlanmadi.'));
  });}finally{db.close();}
}
export async function listArchives():Promise<string[]> {
  const db=await open();try{return await new Promise((resolve,reject)=>{const r=db.transaction(STORE,'readonly').objectStore(STORE).getAllKeys();r.onsuccess=()=>resolve(r.result.filter((k):k is string=>typeof k==='string' && k.startsWith('archive:')).sort().reverse());r.onerror=()=>reject(r.error);});}finally{db.close();}
}
/** Restore atomically and archive the currently open work first. */
export async function restoreArchive(key:string):Promise<DocumentaryDraft> {
  if(!key.startsWith('archive:'))throw new Error('Arxiv topilmadi.');
  const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);let restored:DocumentaryDraft|undefined;let reason:Error|undefined;
    const r=store.get(key);r.onsuccess=()=>{if(!r.result){reason=new Error('Arxiv topilmadi.');tx.abort();return;}restored=r.result as DocumentaryDraft;const current=store.get(KEY);current.onsuccess=()=>{if(current.result?.script)store.put(current.result,archiveKey());store.put(restored,KEY);};};
    tx.oncomplete=()=>resolve(restored!);tx.onerror=tx.onabort=()=>reject(reason ?? tx.error ?? new Error('Arxiv ochilmadi.'));
  });}finally{db.close();}
}
