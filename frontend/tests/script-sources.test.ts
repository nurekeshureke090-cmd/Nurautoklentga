import { test } from 'node:test';
import assert from 'node:assert/strict';
import { optionalScriptWikipedia } from '../src/lib/script-sources';

const snapshot={query:'London Fire',fetchedAt:'2026-01-01',articles:[
  {pageId:1,title:'Great Fire of London',url:'https://en.wikipedia.org/?curid=1',extract:'A'.repeat(100)},
  {pageId:2,title:'Paris',url:'https://en.wikipedia.org/?curid=2',extract:'B'.repeat(100)},
]};
test('optional script lookup returns only potentially related pages, not fact verification', async()=>{
  const found=await optionalScriptWikipedia('London Fire: The City Burns',async()=>snapshot);
  assert.deepEqual(found?.articles.map(a=>a.title),['Great Fire of London']);
  assert.equal(found?.query,'London Fire');
});
test('missing, unrelated or unavailable sources do not block the selected topic', async()=>{
  assert.equal(await optionalScriptWikipedia('Nvidia espionage allegations',async()=>snapshot),undefined);
  assert.equal(await optionalScriptWikipedia('London Fire',async()=>{throw new Error('offline');}),undefined);
});
