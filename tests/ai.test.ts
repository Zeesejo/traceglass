import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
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
      assert.equal(init?.redirect, 'manual');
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

async function listenLocal(server: Server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No local port');
  return 'http://127.0.0.1:' + address.port;
}

async function closeLocal(server: Server) {
  if (!server.listening) return;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

void test('the local model client never follows redirects to another endpoint', async () => {
  let received = 0;
  let status = 307;
  const target = createServer((req, res) => {
    received++;
    req.resume();
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: { content: JSON.stringify(good) } }));
  });
  let targetUrl = '';
  const redirector = createServer((req, res) => {
    req.resume();
    res.writeHead(status, { Location: targetUrl + '/redirect-target' });
    res.end();
  });
  try {
    targetUrl = await listenLocal(target);
    const baseUrl = await listenLocal(redirector);
    for (const code of [307, 308, 301, 302, 303]) {
      status = code;
      await assert.rejects(aiReview(input, { baseUrl }), /redirect/i);
      assert.equal(received, 0, 'redirect destination was contacted');
    }
  } finally {
    await closeLocal(redirector);
    await closeLocal(target);
  }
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

void test('accepts complete short passages with their original offsets', async () => {
  const sources = [
    { id: 'ja', title: 'Status', text: '😀 Intro.\r\n  停止。' },
    { id: 'en', title: 'Status', text: '  It is.' },
  ];
  const result = await aiReview(
    { draft: '停止。\nIt is.', sources },
    {
      fetcher: async () => {
        const claims = [
          { id: 'c1', sourceId: 'ja', quote: '停止。' },
          { id: 'c2', sourceId: 'en', quote: 'It is.' },
        ].map(({ id, sourceId, quote }) => ({
          id,
          verdict: 'supported',
          reason: 'The source states this directly.',
          evidence: [{ sourceId, quote }],
        }));
        return Response.json({
          message: { content: JSON.stringify({ claims }) },
        });
      },
    },
  );

  assert.deepEqual(result.claims.map((claim) => claim.verdict), [
    'supported',
    'supported',
  ]);
  assert.deepEqual(result.claims.map((claim) => claim.evidence[0]), [
    { sourceId: 'ja', quote: '停止。', start: 13, end: 16 },
    { sourceId: 'en', quote: 'It is.', start: 2, end: 8 },
  ]);
});

void test('rejects short fragments, unrelated passages and blank quotations', () => {
  const input = {
    draft: '停止。',
    sources: [
      { id: 'ja', title: 'Status', text: '停止。\n準備完了。' },
      { id: 'en', title: 'Status', text: 'Ready.' },
    ],
  };
  const prepared = prepareReview(input);
  for (const [sourceId, quote] of [
    ['ja', '停止'],
    ['ja', '準備完了。'],
    ['en', '停止。'],
    ['ja', ' '],
    ['ja', ''],
  ]) {
    const review = validateModelReview(
      { claims: [{ ...good.claims[0], evidence: [{ sourceId, quote }] }] },
      prepared,
      'test',
    );
    assert.equal(review.claims[0].verdict, 'review', JSON.stringify(quote));
    assert.deepEqual(review.claims[0].evidence, []);
  }
});
