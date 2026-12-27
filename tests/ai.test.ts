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

void test('AI preparation fills candidate slots after skipping oversized passages', () => {
  const draft = 'The measured thrust was 42 newtons.';
  const oversized =
    'The measured thrust was 42 newtons with ' +
    'additional context '.repeat(200) +
    'recorded.';
  const eligible = 'Measured thrust was 42 newtons on the test stand.';
  const sources = [
    { id: 'long1', title: 'Long one', text: oversized },
    { id: 'long2', title: 'Long two', text: oversized },
    { id: 'long3', title: 'Long three', text: oversized },
    {
      id: 'short1',
      title: 'Short one',
      text: '😀 ' + 'extra '.repeat(600) + eligible + '\r\n  ' + eligible,
    },
    { id: 'short2', title: 'Short two', text: eligible },
    { id: 'short3', title: 'Short three', text: eligible },
    { id: 'short4', title: 'Short four', text: eligible },
  ];
  const prepared = prepareReview({ draft, sources });
  const candidates = prepared.claims[0].candidates;
  assert.deepEqual(
    candidates.map((candidate) => candidate.sourceId),
    ['short1', 'short2', 'short3'],
  );
  for (const candidate of candidates) {
    const source = sources.find((s) => s.id === candidate.sourceId)!;
    assert.equal(source.text.slice(candidate.start, candidate.end), eligible);
  }
  const review = validateModelReview(
    {
      claims: [
        {
          id: 'c1',
          verdict: 'supported',
          reason: 'The available passage states the measured thrust.',
          evidence: [{ sourceId: 'short1', quote: eligible }],
        },
      ],
    },
    prepared,
    'test',
  );
  assert.equal(review.claims[0].verdict, 'supported');
  assert.equal(
    review.claims[0].evidence[0].start,
    sources[3].text.lastIndexOf(eligible),
  );
});

void test('AI candidate length limit is inclusive and never truncates evidence', () => {
  const draft = 'Measured thrust was 42 newtons.';
  const prefix = 'Measured thrust was 42 newtons with ';
  const atLimit = prefix + 'x'.repeat(3500 - prefix.length - 1) + '.';
  const overLimit = prefix + 'x'.repeat(3501 - prefix.length - 1) + '.';
  const longSources = [
    { id: 'long1', title: 'Long one', text: overLimit },
    { id: 'long2', title: 'Long two', text: overLimit },
    { id: 'long3', title: 'Long three', text: overLimit },
  ];
  assert.deepEqual(
    prepareReview({ draft, sources: longSources }).claims[0].candidates,
    [],
  );
  const sources = [
    ...longSources,
    { id: 'boundary', title: 'Boundary', text: atLimit },
  ];
  const candidates = prepareReview({ draft, sources }).claims[0].candidates;
  assert.deepEqual(candidates, [
    { sourceId: 'boundary', quote: atLimit, start: 0, end: 3500 },
  ]);
});
