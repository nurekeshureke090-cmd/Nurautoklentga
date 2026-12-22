import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findWikipediaSources, relevantExcerpt } from '../src/lib/wikipedia-sources';
const extract = 'A real article about a historical event. '.repeat(180);

test('Wikipedia search fetches only bounded page ids and returns attributable extracts', async () => {
  const calls: URL[] = [];
  const request: typeof fetch = async (url, options) => {
    const parsed = new URL(String(url)); calls.push(parsed);
    assert.equal(parsed.origin, 'https://en.wikipedia.org');
    assert.equal(options?.credentials, 'omit');
    assert.equal(options?.referrerPolicy, 'no-referrer');
    if (parsed.searchParams.has('list')) return Response.json({query: {search: [{pageid: 11}, {pageid: 22}, {pageid: 11}, {pageid: -1}]}});
    const pageid = Number(parsed.searchParams.get('pageids'));
    return Response.json({query: {pages: [{pageid, title: pageid === 11 ? 'Event A' : 'Disambiguation', extract, ...(pageid === 22 ? {pageprops: {disambiguation: ''}} : {})}]}});
  };
  const result = await findWikipediaSources('A selected event', request);
  assert.equal(calls.length, 3);
  assert.equal(calls[0]?.searchParams.get('srsearch'), 'A selected event');
  assert.equal(calls[0]?.searchParams.get('origin'), '*');
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0]?.url, 'https://en.wikipedia.org/?curid=11');
  assert.ok(result.articles[0]!.extract.length <= 5500);
  assert.ok(!Number.isNaN(Date.parse(result.fetchedAt)));
});

test('missing, disambiguation, network and oversized responses stop rather than invent sources', async () => {
  await assert.rejects(findWikipediaSources('Some event', async () => Response.json({query: {search: []}})), /maqola topilmadi/);
  let call = 0;
  await assert.rejects(findWikipediaSources('Some event', async () => ++call === 1
    ? Response.json({query: {search: [{pageid: 7}]}})
    : Response.json({query: {pages: [{pageid: 7, title: 'Ambiguous', extract, pageprops: {disambiguation: ''}}]}})), /maqola topilmadi/);
  await assert.rejects(findWikipediaSources('Some event', async () => { throw new Error('offline'); }), /bog‘lanib bo‘lmadi/);
  await assert.rejects(findWikipediaSources('Some event', async () => new Response('x'.repeat(1_500_001))), /bog‘lanib bo‘lmadi/);
});

test('long extracts include the lead and a topic-bearing later passage without exceeding the cap', () => {
  const text = 'Intro '.repeat(500) + 'unrelated '.repeat(400) + 'Nvidia alleged espionage specific material. '.repeat(50);
  const excerpt = relevantExcerpt(text, 'Nvidia alleged espionage');
  assert.ok(excerpt.startsWith('Intro'));
  assert.match(excerpt, /Nvidia alleged espionage/);
  assert.ok(excerpt.length <= 5500);
});
