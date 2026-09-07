import test from 'node:test';
import assert from 'node:assert/strict';
import {
  baselineReview,
  retrieve,
  sentences,
  validateInput,
  reportMarkdown,
} from '../lib/engine.ts';
import { demo } from '../lib/demo.ts';

void test('demo detects the changed number and preserves exact matches', () => {
  const r = baselineReview(demo);
  assert.equal(r.claims.length, 5);
  assert.equal(r.claims[0].verdict, 'supported');
  assert.equal(r.claims[1].verdict, 'conflict');
  assert.equal(r.claims[2].verdict, 'supported');
  assert.notEqual(r.claims[3].verdict, 'supported');
  assert.notEqual(r.claims[4].verdict, 'supported');
});
void test('negation is never declared supported by word overlap', () => {
  const r = baselineReview({
    draft: 'The product does not store user data.',
    sources: [
      { id: 's', title: 'Policy', text: 'The product does store user data.' },
    ],
  });
  assert.notEqual(r.claims[0].verdict, 'supported');
});
void test('unrelated facts have no evidence', () => {
  const r = baselineReview({
    draft: 'Saturn contains frozen diamonds.',
    sources: demo.sources,
  });
  assert.equal(r.claims[0].verdict, 'missing');
});
void test('numeric mismatch is a review flag, not a factuality score', () => {
  const r = baselineReview({
    draft: 'Revenue increased by 51%.',
    sources: [{ id: 's', title: 'Report', text: 'Revenue increased by 15%.' }],
  });
  assert.equal(r.claims[0].verdict, 'conflict');
});
void test('retrieved quotes carry exact source offsets, including repeated text', () => {
  const sources = [
    {
      id: 's',
      title: 'Text',
      text: 'First sentence. Revenue grew by 15%. Revenue grew by 15%.',
    },
  ];
  const e = retrieve('Revenue grew by 15%.', sources);
  for (const p of e)
    assert.equal(sources[0].text.slice(p.start, p.end), p.quote);
  assert.equal(e.length, 2);
  assert.notEqual(e[0].start, e[1].start);
});
void test('sentence segmentation preserves decimals and line-separated claims', () => {
  assert.deepEqual(sentences('Growth was 3.5%.\nRevenue rose.'), [
    'Growth was 3.5%.',
    'Revenue rose.',
  ]);
});
void test('reject empty, oversized, duplicate and invalid source input', () => {
  for (const input of [
    null,
    {},
    { draft: '', sources: demo.sources },
    { draft: 'x'.repeat(12001), sources: demo.sources },
    { draft: 'Valid.', sources: [demo.sources[0], demo.sources[0]] },
    { draft: 'Valid.', sources: [{ id: '../s', title: 'x', text: 'x' }] },
    { draft: 'Valid.', sources: [] },
    { draft: 'A.\n'.repeat(61), sources: demo.sources },
  ])
    assert.throws(() => validateInput(input));
});
void test('report includes the mode and only verbatim evidence', () => {
  const output = reportMarkdown(baselineReview(demo), demo.sources);
  assert.match(output, /Rule-based baseline/);
  assert.match(output, /reduced reported burnout by 24%/);
  assert.match(output, /not a fact-check/);
});
