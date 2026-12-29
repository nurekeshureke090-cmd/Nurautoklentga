import assert from 'node:assert/strict';
import { test } from 'node:test';
import { historyNarrationIssues, historyScriptFromNarration } from '../src/lib/docu/history-narration';

const boilerplate = 'The details of this moment reveal a deeper truth about human nature and the choices we make when facing the unknown.';
test('blocks the repeated boilerplate observed in live History Studio', () => {
  assert.ok(historyNarrationIssues(Array(16).fill(boilerplate).join(' ')).length >= 1);
  assert.throws(() => historyScriptFromNarration('Silk Road', Array(16).fill(boilerplate).join('\n\n')));
});
test('imports narration paragraphs exactly and assigns ordered timings', () => {
  const p1 = 'The Silk Road was not one road. Trade linked many different communities across Asia and the Mediterranean. Traders carried goods, ideas and languages between settlements.';
  const p2 = 'Caravanserais offered shelter and space for animals. Goods could pass through several merchants before reaching buyers in a distant market. The exchange involved more than silk alone: ceramics, spices and precious metals also travelled. These encounters connected local markets to larger networks across regions.';
  const script = historyScriptFromNarration('The Silk Road', p1 + '\n\n' + p2);
  assert.deepEqual(script.structure.map(x=>x.audio), [p1,p2]);
  assert.equal(script.structure[1]?.part, 2);
  assert.equal(script.metadata.wordCount, (p1+' '+p2).split(/\s+/).length);
  assert.equal(historyNarrationIssues(p1+' '+p2).length, 0);
});
