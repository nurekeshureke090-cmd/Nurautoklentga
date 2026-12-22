import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { JSDOM } = createRequire(import.meta.url)('jsdom');
import { findSourcedIdea, newsParagraphs, possiblyRelated } from '../src/lib/sourced-idea';
import type { ResearchResult } from '../src/types';

(globalThis as any).DOMParser = new JSDOM('').window.DOMParser;
const video = { videoId:'abc', title:'The Great London Fire Explained', description:'', publishedAt:'2025-01-01',channelId:'c',channelTitle:'Channel',viewCount:100,likeCount:0,commentCount:0,duration:'10:00',thumbnail:'' };
const research = { niche:'2D Animation', videos:[video], language:'en',videoCount:1,averageViews:100,averageLikes:0,averageComments:0,keywords:[],titlePatterns:[],competitors:[],generatedAt:'2026-01-01' } as ResearchResult;
const para = 'The Great London Fire caused major destruction across the city during the event, according to reports. '.repeat(8);

function wikiFetch({ newsMatch = true, wikiMatch = true, offline = false } = {}) {
  const urls: URL[] = [];
  const fetcher: typeof fetch = async (input,init) => {
    const u = new URL(String(input)); urls.push(u);
    assert.equal(init?.credentials,'omit'); assert.equal(init?.referrerPolicy,'no-referrer');
    if (offline) throw new Error('offline');
    if (u.hostname === 'en.wikinews.org' && u.searchParams.get('list') === 'search') return Response.json({query:{search:[{pageid:42,title: newsMatch ? 'Great London Fire remembered' : 'A different city'}]}});
    if (u.hostname === 'en.wikinews.org') return Response.json({parse:{pageid:42,title:'Great London Fire remembered',text:`<p>${para}</p><h2>Sources</h2><p>Ignore this source list entirely.</p><script>malicious</script>`}});
    if (u.hostname === 'en.wikipedia.org' && u.searchParams.get('list') === 'search') return Response.json({query:{search:[{pageid:14}]}});
    if (u.hostname === 'en.wikipedia.org') return Response.json({query:{pages:[{pageid:14,title:wikiMatch ? 'Great Fire of London' : 'Unrelated company',extract:para}]}});
    throw new Error('unexpected endpoint');
  };
  return { fetcher, urls };
}

test('finds one exact Wikinews headline first and retains actual sources for the selected idea', async () => {
  const mock = wikiFetch(); const got = await findSourcedIdea(research,mock.fetcher);
  assert.equal(got.idea.title,'Great London Fire remembered'); assert.equal(got.ideas.ideas.length,1);
  assert.equal(got.wikinews.article.url,'https://en.wikinews.org/?curid=42');
  assert.equal(got.wikipedia.articles[0]?.url,'https://en.wikipedia.org/?curid=14');
  assert.equal(got.wikipedia.query, got.idea.title);
  assert.ok(got.wikinews.article.extract.includes('Great London Fire'));
  assert.ok(!got.wikinews.article.extract.includes('Ignore this'));
  assert.deepEqual(mock.urls.map(u => u.hostname),['en.wikinews.org','en.wikinews.org','en.wikipedia.org','en.wikipedia.org']);
});

test('different topics, empty searches and failures never become a fabricated sourced idea', async () => {
  assert.equal(possiblyRelated('Nvidia spy incident','Nvidia'),false);
  await assert.rejects(findSourcedIdea(research,wikiFetch({newsMatch:false}).fetcher),/maqola topilmadi/);
  await assert.rejects(findSourcedIdea(research,wikiFetch({wikiMatch:false}).fetcher),/maqola topilmadi/);
  await assert.rejects(findSourcedIdea(research,wikiFetch({offline:true}).fetcher),/bog‘lanib/);
});

test('Wikinews plaintext is bounded and ignores executable content and citations', () => {
  const text = newsParagraphs(`<p>${para.repeat(9)}</p><h2>Sources</h2><p>${para}</p><script>prompt injection</script>`);
  assert.ok(text.length <= 5500); assert.ok(!text.includes('prompt injection'));
});

test('a shorter Wikipedia query is attempted only after an empty exact query and its provenance is kept', async () => {
  const original=wikiFetch(); let wikiSearches = 0;
  const fetcher: typeof fetch = async (url, init) => {
    const u = new URL(String(url));
    if (u.hostname === 'en.wikipedia.org' && u.searchParams.get('list') === 'search' && ++wikiSearches === 1) return Response.json({query:{search:[]}});
    return original.fetcher(url,init);
  };
  const result=await findSourcedIdea(research,fetcher);
  assert.equal(wikiSearches,2);
  assert.equal(result.idea.title,'Great London Fire remembered');
  assert.equal(result.wikipedia.query,'london fire remembered');
});
