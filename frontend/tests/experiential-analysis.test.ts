import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { aiApi } from '../src/lib/api';
import { saveGateway } from '../src/lib/experiential';
import type { ResearchResult } from '../src/types';
function storage() {
  const data = new Map<string, string>();
  return {getItem:(k:string)=>data.get(k) ?? null, setItem:(k:string,v:string)=>{data.set(k,v);}, removeItem:(k:string)=>{data.delete(k);}};
}
const oldFetch = globalThis.fetch;
afterEach(() => {globalThis.fetch=oldFetch; for(const key of ['window','localStorage','sessionStorage']) Reflect.deleteProperty(globalThis,key);});
test('analysis passes session gateway choice to the backend without placing the key in the body', async () => {
  const local=storage(), session=storage();
  Object.assign(globalThis,{localStorage:local,sessionStorage:session,window:{localStorage:local,crypto:webcrypto,location:{origin:'https://example.test'}}});
  saveGateway({enabled:true,key:'test-session-key',model:'gpt-6-luna'});
  globalThis.fetch=async (url,init) => {
    assert.equal(String(url),'/backend/ai/analyze');
    const headers=init?.headers as Record<string,string>;
    assert.equal(headers['X-Nurauto-Provider'],'experiential');
    assert.equal(headers['X-Experiential-Key'],'test-session-key');
    assert.equal(headers['X-Experiential-Model'],'gpt-6-luna');
    assert.doesNotMatch(String(init?.body),/test-session-key/);
    return Response.json({success:true,data:{metrics:{model:'gpt-6-luna'},analysis:{}}});
  };
  const result=await aiApi.analyze({niche:'history'} as ResearchResult);
  assert.equal(result.metrics.model,'gpt-6-luna');
  assert.equal(local.getItem('nurauto_experiential_session'),null);
});
