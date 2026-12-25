import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { makeServer } from '../server/local.ts';
import { baselineReview } from '../lib/engine.ts';
import { demo } from '../lib/demo.ts';

void test('local API validates origins, content types, methods and request JSON', async () => {
  const port = 4187;
  const server = makeServer({
    port,
    reviewer: async (input) => baselineReview(input),
  });
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  );
  try {
    const url = 'http://127.0.0.1:' + port;
    assert.equal((await fetch(url + '/api/review')).status, 405);
    assert.equal(
      (
        await fetch(url + '/api/review', {
          method: 'POST',
          headers: {
            Origin: 'https://evil.example',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(demo),
        })
      ).status,
      403,
    );
    assert.equal(
      (await fetch(url + '/api/review', { method: 'POST', body: 'x' })).status,
      415,
    );
    assert.equal(
      (
        await fetch(url + '/api/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{',
        })
      ).status,
      400,
    );
    const response = await fetch(url + '/api/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(demo),
    });
    assert.equal(response.status, 200);
    assert.equal(
      ((await response.json()) as { claims: unknown[] }).claims.length,
      5,
    );
    assert.equal((await fetch(url + '/package.json')).status, 404);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});

function requestTarget(port: number, path: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, path, method: 'GET' },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.setTimeout(3000, () => {
      req.destroy(new Error('Local HTTP test timed out'));
    });
    req.end();
  });
}

void test('malformed targets return 400 and leave the API healthy', async () => {
  const port = 4188;
  const server = makeServer({ port });
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  );
  try {
    for (const target of ['http://[', '//[']) {
      assert.equal(await requestTarget(port, target), 400);
    }
    assert.equal(await requestTarget(port, '/api/health'), 200);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});

void test('JSON media type is matched exactly, ignoring case and parameters', async () => {
  const port = 4189;
  let reviews = 0;
  const server = makeServer({
    port,
    reviewer: async (input) => {
      reviews++;
      return baselineReview(input);
    },
  });
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  );
  try {
    const url = 'http://127.0.0.1:' + port + '/api/review';
    for (const [mediaType, expected] of [
      ['application/json-not-json', 415],
      ['application/jsonx', 415],
      ['text/plain', 415],
      ['application/json', 200],
      ['Application/JSON', 200],
      ['application/json; charset=utf-8', 200],
    ] as const) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': mediaType },
        body: JSON.stringify(demo),
      });
      assert.equal(response.status, expected, mediaType);
      await response.text();
    }
    assert.equal(reviews, 3);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});
