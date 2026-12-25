import test from 'node:test';
import assert from 'node:assert/strict';
import {
  baselineReview,
  createRetriever,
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

void test('exact support outranks more than three tied lexical candidates', () => {
  const draft = 'The product is safe to use.';
  const sources = [
    { id: 's1', title: 'One', text: 'A product is safe to use.' },
    { id: 's2', title: 'Two', text: 'The product was safe to use.' },
    { id: 's3', title: 'Three', text: 'The product is safe for use.' },
    { id: 's4', title: 'Four', text: 'Intro. The product is safe to use.' },
  ];
  const review = baselineReview({ draft, sources });
  assert.equal(review.claims[0].verdict, 'supported');
  assert.equal(review.claims[0].evidence[0].sourceId, 's4');
  assert.equal(retrieve(draft, sources)[0].sourceId, 's4');
});

void test('exact short sentences survive stopword filtering without matching unrelated text', () => {
  const sources = [{ id: 's', title: 'Source', text: 'It is. It was.' }];
  assert.equal(
    baselineReview({ draft: 'It is.', sources }).claims[0].verdict,
    'supported',
  );
  assert.deepEqual(retrieve('It can.', sources), []);
  assert.deepEqual(
    retrieve('...', [{ id: 's', title: 'Source', text: '...' }]),
    [],
  );
});

void test('reusable retrieval preserves offsets, limits and result isolation', () => {
  const source = {
    id: 's',
    title: 'Report',
    text: '😀 Intro.\r\n  Café sales grew.\nCafé sales grew.',
  };
  const lookup = createRetriever([source]);
  const claim = 'Café sales grew.';
  const matches = lookup(claim);
  assert.equal(matches.length, 2);
  assert.deepEqual(matches, retrieve(claim, [source]));
  for (const e of matches)
    assert.equal(source.text.slice(e.start, e.end), e.quote);
  assert.ok(matches[0].start < matches[1].start);
  assert.deepEqual(lookup(claim, 1), matches.slice(0, 1));
  assert.deepEqual(lookup(claim, 0), []);
  matches[0].quote = 'Modified outside the index';
  assert.equal(lookup(claim)[0].quote, claim);
});

void test('questions and differently capitalized terms cannot establish exact support', () => {
  for (const [draft, text] of [
    ['The battery is approved.', 'The battery is approved?'],
    ['The sample contains Co.', 'The sample contains CO.'],
    ['The device is approved!', 'The device is approved.'],
    ['The device is approved.', 'The device is approved'],
  ]) {
    const sources = [{ id: 's', title: 'Source', text }];
    const claim = baselineReview({ draft, sources }).claims[0];
    assert.equal(claim.verdict, 'review', text);
    assert.equal(claim.evidence[0].quote, text);
  }
});

void test('only whitespace normalization is permitted for an exact match', () => {
  const draft = 'The sample contains Co.';
  const sources = [
    { id: 'a', title: 'Different term', text: 'The sample contains CO.' },
    { id: 'b', title: 'Original term', text: 'The sample  contains\tCo.' },
  ];
  const claim = baselineReview({ draft, sources }).claims[0];
  assert.equal(claim.verdict, 'supported');
  assert.equal(claim.evidence[0].sourceId, 'b');
  assert.equal(claim.evidence[0].quote, sources[1].text);
});

void test('punctuation-only passages cannot establish support', () => {
  const draft = '---';
  const sources = [{ id: 's', title: 'Source', text: draft }];
  assert.deepEqual(retrieve(draft, sources), []);
  assert.equal(baselineReview({ draft, sources }).claims[0].verdict, 'missing');
});

void test('Markdown export renders literal emphasis markers and keeps source offsets', () => {
  const draft = 'The literal identifier is *alpha*.';
  const sources = [{ id: 's', title: 'Checklist [draft] *v2*', text: draft }];
  const review = baselineReview({ draft, sources });
  const original = structuredClone(review);
  const output = reportMarkdown(review, sources);

  assert.equal(review.claims[0].verdict, 'supported');
  const evidence = review.claims[0].evidence[0];
  assert.equal(sources[0].text.slice(evidence.start, evidence.end), draft);
  assert.deepEqual(review, original);
  assert.ok(output.includes(String.raw`The literal identifier is \*alpha\*.`));
  assert.ok(output.includes(String.raw`**Checklist \[draft\] \*v2\***`));
  assert.ok(
    output.includes(
      String.raw`> The literal identifier is \*alpha\*.`,
    ),
  );
});

void test('Markdown export keeps multiline source and model strings inside literal content', () => {
  const quote =
    '😀 First line.\r\n# New section\n\n    code\n<script>\nwww.example.test';
  const title = 'Title\n\n# injected [link](https://example.test)';
  const reason =
    '1. First\n- second\n<script> &lt; ![image](https://example.test)\nname@example.test';
  const sources = [{ id: 's', title, text: quote }];
  const review = {
    mode: 'ai' as const,
    model: '*model*',
    createdAt: '2026-01-01T00:00:00Z',
    claims: [
      {
        id: 'c1',
        text: '[click](https://example.test)',
        reason,
        verdict: 'review' as const,
        evidence: [{ sourceId: 's', quote, start: 0, end: quote.length }],
      },
    ],
  };
  const output = reportMarkdown(review, sources);

  assert.deepEqual(
    output.split('\n').filter((line) => /^#/.test(line)),
    ['# Traceglass evidence review', '## 1. Needs review'],
  );
  assert.ok(output.includes(String.raw`AI · \*model\*`));
  assert.ok(output.includes(String.raw`\[click\]\(https\://example.test\)`));
  assert.ok(
    output.includes(
      String.raw`Title<br><br>\# injected \[link\]\(https\://example.test\)`,
    ),
  );
  assert.ok(
    output.includes(
      String.raw`1\. First<br>\- second<br>\<script\> \&lt; \!\[image\]\(https\://example.test\)<br>name\@example.test`,
    ),
  );
  assert.ok(
    output.includes(
      String.raw`> 😀 First line.<br>\# New section<br><br>&#32;&#32;&#32;&#32;code<br>\<script\><br>www\.example.test`,
    ),
  );
  assert.ok(!output.includes('<script>'));
  assert.equal(sources[0].text.slice(0, review.claims[0].evidence[0].end), quote);
});
