import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverFlowImages, supportsFlowImageRecovery } from '../src/lib/flow-extension';

test('only compatible Chrome bridge versions can read prior Flow results', () => {
  assert.equal(supportsFlowImageRecovery('1.4.4'),false);
  assert.equal(supportsFlowImageRecovery('1.4.5'),true);
  assert.equal(supportsFlowImageRecovery('1.5.0'),true);
  assert.equal(supportsFlowImageRecovery('2.0.0'),true);
  assert.equal(supportsFlowImageRecovery(null),false);
  assert.equal(supportsFlowImageRecovery('bad'),false);
});

test('recovery reads candidate events only for its own job, without starting generation', async () => {
  const previous = globalThis.window; const listeners = new Set<(event: any) => void>(); const messages: any[]=[];
  const fake: any = {location:{origin:'https://nurautoklentga.vercel.app'},addEventListener:(_type:string,fn:any)=>listeners.add(fn),removeEventListener:(_type:string,fn:any)=>listeners.delete(fn),postMessage:(value:any)=>messages.push(value)};
  Object.assign(globalThis,{window:fake});
  try {
    const media: any[]=[];
    const run = recoverFlowImages(item => media.push(item));
    assert.equal(messages[0].type,'RECOVER_IMAGES'); assert.ok(!messages.some(m=>m.type==='START'));
    const jobId=messages[0].jobId;
    const emit=(payload:any,origin='https://nurautoklentga.vercel.app')=>listeners.forEach(fn=>fn({source:fake,origin,data:{source:'nurauto-ext',jobId,...payload}}));
    emit({type:'RECOVERY_ITEM',id:'1',base64:'cG5n',mimeType:'image/png'},'https://attacker.test');
    emit({type:'RECOVERY_ITEM',id:'1',base64:'cG5n',mimeType:'image/png'});
    emit({type:'RECOVERY_DONE',count:1});
    assert.equal(await run.promise,1); assert.equal(media.length,1);assert.equal(listeners.size,0);
  } finally { if(previous)globalThis.window=previous; else Reflect.deleteProperty(globalThis,'window'); }
});
