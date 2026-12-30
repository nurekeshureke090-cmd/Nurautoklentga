import test from 'node:test';
import assert from 'node:assert/strict';
import { getHorrorGatewayConfig, horrorCatalog, horrorAttempt, rankHorrorCandidates, retryAfterSeconds } from '../src/modules/ai/horror-gateway.js';

const conf=getHorrorGatewayConfig({FREE_AI_URL:'https://gateway.example/api/v1/chat/completions',FREE_AI_KEY:'test-key',FREE_AI_MODELS:'model-good, model-bad, model-good',HORROR_PREFERRED_MODEL:'model-good'});
test('gateway config preserves API path and exact configured model IDs',()=>{
 assert.equal(conf.base,'https://gateway.example/api/v1');assert.deepEqual(conf.models,['model-good','model-bad']);
 assert.throws(()=>getHorrorGatewayConfig({FREE_AI_URL:'https://gateway.example/?key=secret',FREE_AI_KEY:'test-key'}),/FREE_AI_URL/);
});
test('catalog reports actual advertised IDs, not invented model names',async()=>{
 const result=await horrorCatalog(conf,async(input,init)=>{assert.equal(input,'https://gateway.example/api/v1/models');assert.equal(init?.redirect,'error');return Response.json({data:[{id:'groq/test'},{id:'nvidia/test'},{id:'bad id'}]});});
 assert.equal(result.state,'ok');assert.deepEqual(result.models,['groq/test','nvidia/test']);
});
test('probe reports error code safely without provider raw payload or API key',async()=>{
 const result=await horrorAttempt(conf,'model-bad','benchmark',550,1500,async()=>new Response('secret provider details test-key',{status:429}));
 assert.equal(result.status,429);assert.equal(result.state,'http');assert.doesNotMatch(JSON.stringify(result),/secret provider details|test-key/);
});
test('probe verifies returned actual model and refuses empty/truncated output',async()=>{
 const mock=(content:string,finish_reason='stop')=>async()=>Response.json({model:'nvidia/actual',choices:[{message:{content},finish_reason}]});
 const result=await horrorAttempt(conf,'model-good','benchmark',550,1500,mock('An original opening.'));
 assert.equal(result.state,'ok');assert.equal(result.actualModel,'nvidia/actual');assert.equal(result.sample,'An original opening.');
 assert.equal((await horrorAttempt(conf,'model-good','x',550,1500,mock('unfinished','length'))).state,'truncated');
 assert.equal((await horrorAttempt(conf,'model-good','x',550,1500,mock(''))).state,'empty');
});
test('selection prefers chosen model and previously tested fallbacks, never invents paid providers',()=>{
 assert.deepEqual(rankHorrorCandidates(conf,'auto-select',[]),['model-good','model-bad']);
 assert.deepEqual(rankHorrorCandidates(conf,'model-bad',['nvidia/actual'],['nvidia/actual','not-allowed']),['model-bad','model-good','nvidia/actual']);
});

test('reasoning budget stays low and explicit Retry-After is preserved',async()=>{
 const result=await horrorAttempt(conf,'model-good','write a complete story',4000,1500,async(_input,init)=>{
   const payload=JSON.parse(String(init?.body));assert.equal(payload.reasoning_effort,'low');assert.equal(payload.max_tokens,4000);
   return new Response('private details',{status:429,headers:{'Retry-After':'42'}});
 });
 assert.equal(result.retryAfterSeconds,42);assert.equal(result.status,429);assert.doesNotMatch(JSON.stringify(result),/private details/);
 assert.equal(retryAfterSeconds(null),undefined);assert.equal(retryAfterSeconds('invalid'),undefined);
 assert.equal(retryAfterSeconds('Wed, 30 Dec 2026 12:00:30 GMT',Date.parse('Wed, 30 Dec 2026 12:00:00 GMT')),30);
});
test('smart routing requires an existing auto configuration and live model catalog',()=>{
 const auto=getHorrorGatewayConfig({FREE_AI_URL:'https://gateway.example',FREE_AI_KEY:'test-key',FREE_AI_MODELS:'auto'});
 assert.deepEqual(rankHorrorCandidates(auto,'auto:smart',['model-good']),['auto:smart','auto']);
 assert.deepEqual(rankHorrorCandidates(auto,'auto:smart',[]),['auto']);
});
