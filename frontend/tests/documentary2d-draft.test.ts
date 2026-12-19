import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listArchives, patchDraft, readDraft, restoreArchive } from '../src/lib/documentary2d/draft';

test('new script archives previous audio and hook, and it can be restored',async()=>{
  await patchDraft({topic:'Rome',script:'old',revision:'r1',voiceChunks:[{id:'0',bytes:new Uint8Array([1,2]),mimeType:'audio/wav'}],hook:new Blob(['video'])});
  await patchDraft({scriptRequestId:'req2',scriptPending:true});
  await patchDraft({topic:'Japan',script:'new',revision:'r2',voiceChunks:[],hook:undefined,scriptPending:false},{requestId:'req2'},true);
  assert.equal((await readDraft()).script,'new');
  const keys=await listArchives();assert.equal(keys.length,1);
  const restored=await restoreArchive(keys[0]!);
  assert.equal(restored.script,'old');assert.equal(restored.scriptPending,false);assert.deepEqual([...restored.voiceChunks![0]!.bytes],[1,2]);assert.equal(await restored.hook!.text(),'video');
  assert.equal((await readDraft()).topic,'Rome');assert.equal((await listArchives()).length,2);
});

test('stale audio and script requests cannot overwrite a newer draft',async()=>{
  await patchDraft({script:'same',revision:'r1',scriptRequestId:'a'});
  await patchDraft({script:'same',revision:'r2',scriptRequestId:'b'});
  await assert.rejects(patchDraft({voiceChunks:[]},{script:'same',revision:'r1'}),/boshqa oynada/);
  await assert.rejects(patchDraft({script:'outdated'},{requestId:'a'}),/boshqa oynada/);
  assert.equal((await readDraft()).script,'same');assert.equal((await readDraft()).revision,'r2');
});
