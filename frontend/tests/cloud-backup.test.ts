import test from 'node:test';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {cloudOwner,openCloudData,sealCloudData} from '../src/server/cloud-backup/security';
import {sanitizeCloudSnapshot} from '../src/lib/cloud-backup-data';

test('cloud backup isolates real users, rejects guests and binds encrypted snapshots to the owner',()=>{
  const oldJwt=process.env.JWT_SECRET,oldKey=process.env.CLOUD_BACKUP_SECRET;
  process.env.JWT_SECRET='jwt-test-secret-0123456789abcdefgh';process.env.CLOUD_BACKUP_SECRET='cloud-test-secret-0123456789abcdefgh';
  try {
    const token=(id:string)=>`Bearer ${jwt.sign({googleId:id},process.env.JWT_SECRET!,{expiresIn:60})}`;
    const a=cloudOwner(token('12345678901234567890')), b=cloudOwner(token('98765432109876543210'));
    assert.notEqual(a,b);assert.throws(()=>cloudOwner(token('guest-user')),/AUTH_REQUIRED/);assert.throws(()=>cloudOwner('Bearer invalid'),/AUTH_REQUIRED/);
    const sealed=sealCloudData(a,'secret API key and work');assert.doesNotMatch(sealed,/secret API key/);assert.equal(openCloudData(a,sealed),'secret API key and work');assert.throws(()=>openCloudData(b,sealed));
    const parts=sealed.split(':');parts[2]=Buffer.alloc(16,1).toString('base64');assert.throws(()=>openCloudData(a,parts.join(':')));
    delete process.env.CLOUD_BACKUP_SECRET;assert.throws(()=>sealCloudData(a,'x'),/CLOUD_KEY_REQUIRED/);
  } finally {if(oldJwt===undefined) delete process.env.JWT_SECRET;else process.env.JWT_SECRET=oldJwt;if(oldKey===undefined)delete process.env.CLOUD_BACKUP_SECRET;else process.env.CLOUD_BACKUP_SECRET=oldKey;}
});
test('text backup preserves work, styles, prompt and keys but strips media at every level',()=>{
  const snapshot=sanitizeCloudSnapshot({version:1,settings:{apiKeys:{geminiKey:'secret'},characters:[{id:'c',imageDataUrl:'data:image/png;base64,abc'}]},projects:[{id:'p',title:'Title',scriptText:'Script',pipelineSnapshot:{src:'blob:x',narration:'Voice text'}}],works:[{id:'w',style:'style',script:{title:'Script'},media:[{src:'data:image/png;base64,abc'}],voiceover:{audioUrl:'x'},thumbnailVersions:[{concept:'text',imageUrl:'https://example.test/image'}]}]});
  assert.equal((snapshot.settings.apiKeys as any).geminiKey,'secret');assert.equal(snapshot.projects[0]!.scriptText,'Script');assert.equal((snapshot.works[0]!.script as any).title,'Script');
  const json=JSON.stringify(snapshot);assert.doesNotMatch(json,/data:image|blob:x|example.test\/image|audioUrl|imageDataUrl|"media"/);assert.match(json,/"concept":"text"/);
  assert.throws(()=>sanitizeCloudSnapshot({version:1,settings:{},projects:[],works:[{}]}));
  assert.throws(()=>sanitizeCloudSnapshot({version:1,settings:{},projects:[],works:[],extra:'x'}));
});
test('cloud route rejects guests and cross-origin posts before any database call',async()=>{
  const {GET,POST}=await import('../src/app/api/cloud-backup/route');
  const old=process.env.JWT_SECRET;process.env.JWT_SECRET='jwt-test-secret-0123456789abcdefgh';
  try {
    const token=jwt.sign({googleId:'guest-user'},process.env.JWT_SECRET,{expiresIn:60});
    const headers={origin:'https://example.test',host:'example.test',authorization:`Bearer ${token}`};
    assert.equal((await POST(new Request('https://example.test/api/cloud-backup',{method:'POST',headers:{...headers,origin:'https://evil.test'},body:'{}'}))).status,403);
    assert.equal((await POST(new Request('https://example.test/api/cloud-backup',{method:'POST',headers,body:'{}'}))).status,401);
    assert.equal((await GET(new Request('https://example.test/api/cloud-backup',{headers}))).status,401);
  } finally {if(old===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=old;}
});

test('insert-only restore never overwrites a local Studio work',async()=>{
  const {newStudioWork,saveStudioWork,loadStudioWork,restoreStudioWorkIfMissing}=await import('../src/lib/unified-studio');
  const voice={language:'en' as const,voice:'en-US-AriaNeural',rate:0,pitch:0,volume:0};
  const local={...newStudioWork('restore-test-1',voice,'local-style'),updatedAt:1};
  await saveStudioWork(local);
  assert.equal(await restoreStudioWorkIfMissing({...local,style:'cloud-style'}),false);
  assert.equal((await loadStudioWork(local.id))?.style,'local-style');
  assert.equal(await restoreStudioWorkIfMissing({...local,id:'restore-test-2',style:'cloud-style'}),true);
  assert.equal((await loadStudioWork('restore-test-2'))?.style,'cloud-style');
});
