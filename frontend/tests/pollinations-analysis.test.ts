import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateBrowserAnalysis } from '../src/lib/pollinations-analysis';
import type { ResearchResult } from '../src/types';
const research = { niche:'History', source:'channel', videos:[{title:'Old Rome', viewCount:42}] } as ResearchResult;

test('browser analysis sends minimal public data with no credentials and normalizes output', async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url,'https://text.pollinations.ai/openai');
    assert.equal(options?.credentials,'omit'); assert.equal(options?.referrerPolicy,'no-referrer');
    assert.match(String(options?.body),/Old Rome/); assert.match(String(options?.body),/Do not claim competitor/);
    return Response.json({choices:[{message:{content:'```json\n{"marketSummary":"History","recommendedDirection":"Test","successfulPatterns":["Stories",3],"confidence":300}\n```'}}]});
  };
  try { const result=await generateBrowserAnalysis(research);assert.deepEqual(result.analysis.successfulPatterns,['Stories']);assert.equal(result.analysis.confidence,100);assert.match(result.metrics.model,/Pollinations/); }
  finally {globalThis.fetch=previous;}
});
test('analysis reports limits and invalid responses and respects abort', async()=>{
  const previous=globalThis.fetch;let calls=0;
  try {
    globalThis.fetch=async()=>{calls++;return new Response('',{status:402,headers:{'Retry-After':'15'}});};
    await assert.rejects(generateBrowserAnalysis(research),/15 soniyadan/); assert.equal(calls,1);
    globalThis.fetch=async()=>Response.json({choices:[{message:{content:'{"marketSummary":""}'}}]});
    await assert.rejects(generateBrowserAnalysis(research),/to‘liq tahlil/);
    const ctrl=new AbortController();ctrl.abort(); await assert.rejects(generateBrowserAnalysis(research,ctrl.signal),/Bekor qilindi/);
  } finally {globalThis.fetch=previous;}
});
