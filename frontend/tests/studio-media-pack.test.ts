import test from 'node:test';
import assert from 'node:assert/strict';
import {packStudio,unpackStudio,studioHash,STUDIO_CHUNK_SIZE} from '../src/lib/studio-media-pack';
test('large repeated media is stored once and survives UTF-16 chunk boundaries',async()=>{
 const data='data:audio/wav;base64,'+'abcd'.repeat(190000);
 const value={id:'sample',audioParts:[data],voiceover:{parts:[data]},image:{src:'x'.repeat(STUDIO_CHUNK_SIZE-1)+'😀'+'q'.repeat(STUDIO_CHUNK_SIZE)}};
 const p=await packStudio(value);assert.equal(p.groups.length,3);
 assert.deepEqual(await unpackStudio(p.groups,async h=>p.chunks.get(h)!),value);
});
test('corrupt or missing chunk must not restore',async()=>{
 const p=await packStudio({a:'hello'});
 await assert.rejects(unpackStudio(p.groups,async()=>'{"a":"wrong"}'),/tekshiruvi/);
 await assert.rejects(unpackStudio([['x']],async()=>''),/formati/);
});
test('same media chunks keep stable addresses on new metadata',async()=>{
 const a='data:image/jpeg;base64,'+'AB'.repeat(300000);
 const first=await packStudio({title:'First',a});const second=await packStudio({title:'Second',a});
 assert.deepEqual(first.groups[1],second.groups[1]);assert.notEqual(first.groups[0]![0],second.groups[0]![0]);
 assert.equal(await studioHash('x'), '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881');
});
