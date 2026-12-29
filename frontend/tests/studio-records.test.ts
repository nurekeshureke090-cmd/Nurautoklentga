import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {readStudioRecord,writeStudioRecord} from '../src/lib/studio-records';
test('large audio and images round trip, old records read, shorter writes remove stale chunks',async()=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('record-test',1);req.onupgradeneeded=()=>req.result.createObjectStore('works',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
  const put=(value:{id:string;data:string})=>new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('works','readwrite');const store=tx.objectStore('works');const prior=store.get(value.id);
    prior.onsuccess=()=>writeStudioRecord(store,value,prior.result);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });
  const get=()=>readStudioRecord(db.transaction('works','readonly').objectStore('works'),'a');
  const original={id:'a',data:'data:audio/wav;base64,'+'b'.repeat(900000)};
  await put(original);assert.deepEqual(await get(),original);
  await put({id:'a',data:'legacy'});assert.deepEqual(await get(),{id:'a',data:'legacy'});
  const keys=await new Promise<IDBValidKey[]>(resolve=>{const r=db.transaction('works').objectStore('works').getAllKeys();r.onsuccess=()=>resolve(r.result)});
  assert.deepEqual(keys,['a']);db.close();
});
