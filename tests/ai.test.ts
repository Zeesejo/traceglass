import test from 'node:test';
import assert from 'node:assert/strict';
import { aiReview, prepareReview, validateModelReview } from '../lib/ai.ts';
const input = {
  draft: 'Revenue grew by 15%.',
  sources: [{ id: 's1', title: 'Report', text: 'Revenue grew by 15%.' }],
};
const prepared = prepareReview(input);
const good = {
  claims: [
    {
      id: 'c1',
      verdict: 'supported',
      reason: 'The source states this directly.',
      evidence: [{ sourceId: 's1', quote: 'Revenue grew by 15%.' }],
    },
  ],
};
void test('validates model quotations against the retrieved original source', () => {
  const r = validateModelReview(good, prepared, 'test');
  assert.equal(r.claims[0].verdict, 'supported');
  assert.equal(r.claims[0].evidence[0].start, 0);
});
void test('invented quotes and unknown sources downgrade the model verdict', () => {
  for (const evidence of [
    [{ sourceId: 's1', quote: 'Revenue grew by 99%.' }],
    [{ sourceId: 'fiction', quote: 'Revenue grew by 15%.' }],
    [],
  ]) {
    assert.equal(
      validateModelReview(
        { claims: [{ ...good.claims[0], evidence }] },
        prepared,
        'test',
      ).claims[0].verdict,
      'review',
    );
  }
});
void test('rejects missing claims, duplicate ids, invalid labels and wrong shape', () => {
  for (const data of [
    { claims: [] },
    { claims: [{ ...good.claims[0], id: 'fake' }] },
    { claims: [{ ...good.claims[0], verdict: 'definitely true' }] },
    null,
  ])
    assert.throws(() => validateModelReview(data, prepared, 'test'));
});
void test('model transport uses structured output and never changes original claim text', async () => {
  const r = await aiReview(input, {
    fetcher: async (_url, init) => {
      const request = JSON.parse(init!.body as string);
      assert.equal(request.stream, false);
      assert.equal(request.format.type, 'object');
      assert.match(request.messages[0].content, /untrusted data/);
      return new Response(
        JSON.stringify({ message: { content: JSON.stringify(good) } }),
        { status: 200 },
      );
    },
  });
  assert.equal(r.claims[0].text, input.draft);
});
void test('malformed model JSON fails explicitly', async () => {
  await assert.rejects(
    aiReview(input, {
      fetcher: async () =>
        new Response(JSON.stringify({ message: { content: 'not JSON' } })),
    }),
    /malformed JSON/,
  );
});
void test('cloud models and remote Ollama endpoints are rejected before transmission', async () => {
  await assert.rejects(
    aiReview(input, { baseUrl: 'https://example.com' }),
    /loopback/,
  );
  await assert.rejects(
    aiReview(input, { model: 'qwen3:cloud' }),
    /locally installed/,
  );
});

void test('AI preparation includes an exact candidate after tied near matches', () => {
  const draft = 'The product is safe to use.';
  const sources = [
    { id: 's1', title: 'One', text: 'A product is safe to use.' },
    { id: 's2', title: 'Two', text: 'The product was safe to use.' },
    { id: 's3', title: 'Three', text: 'The product is safe for use.' },
    { id: 's4', title: 'Four', text: draft },
  ];
  const prepared = prepareReview({ draft, sources });
  assert.equal(prepared.claims[0].candidates.length, 3);
  assert.equal(prepared.claims[0].candidates[0].sourceId, 's4');
  assert.equal(prepared.claims[0].candidates[0].quote, draft);
});
