import test from 'node:test';
import assert from 'node:assert/strict';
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
