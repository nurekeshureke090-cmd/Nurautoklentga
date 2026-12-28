import assert from 'node:assert/strict';
import test from 'node:test';
import { addArchivePortraits, findPortrait, personNames } from '../src/lib/archive-photos';

const mock = (license: string, type = 'Q5') => (async (url: string) => {
  if (url.includes('wbsearchentities')) return Response.json({ search: [{ id: 'Q1' }] });
  if (url.includes('wbgetentities')) return Response.json({ entities: { Q1: { claims: { P31: [{ mainsnak: { datavalue: { value: { id: type } } } }], P18: [{ mainsnak: { datavalue: { value: 'a.jpg' } } }] } } } });
  if (url.includes('commons.wikimedia')) return Response.json({ query: { pages: { 1: { imageinfo: [{ thumburl: 'https://x/a.jpg', descriptionurl: 'https://x/File:a', extmetadata: { LicenseShortName: { value: license } } }] } } } });
  return new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'image/jpeg' } });
}) as unknown as typeof fetch;

test('finds names and drops leading words', () => {
  assert.deepEqual(personNames('Then Franz Ferdinand met Wilhelm II.'), ['Franz Ferdinand', 'Wilhelm II']);
});
test('accepts only public-domain portraits of people', async () => {
  assert.equal((await findPortrait('Gavrilo Princip', mock('Public domain')))?.name, 'Gavrilo Princip');
  assert.equal(await findPortrait('Gavrilo Princip', mock('CC BY-SA 4.0')), null);
  assert.equal(await findPortrait('Austria Hungary', mock('Public domain', 'Q6256')), null);
});
test('uses each person once', async () => {
  const out = await addArchivePortraits([{ voiceText: 'Franz Ferdinand arrived.' }, { voiceText: 'Franz Ferdinand left.' }], mock('CC0'));
  assert.deepEqual(out.map((f) => !!f.archive), [true, false]);
});
