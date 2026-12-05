// Router smoke tests — run with `npm test` (builds dist first).
// DEMO_MODE exercises the no-Ollama path used by the Vercel demo.
process.env.DEMO_MODE = 'true';
process.env.OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:1';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');

const app = require('../dist/index.js').default;

async function withServer(fn) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('GET /health responds with router identity', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.service, 'router');
    assert.ok(['healthy', 'degraded'].includes(body.status));
  });
});

test('GET /models in demo mode returns the demo model', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/models`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.demo, true);
    assert.equal(body.data.models.length, 1);
  });
});

test('POST /chat in demo mode returns a canned reply', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'demo', messages: [{ role: 'user', content: 'hello' }] }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(typeof body.data.message.content === 'string');
    assert.ok(body.data.message.content.length > 0);
  });
});

test('POST /chat validates the request body', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_REQUEST');
  });
});

test('POST /v1/chat/completions returns an OpenAI-shaped reply', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'demo', messages: [{ role: 'user', content: 'hello' }] }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.choices));
    assert.ok(body.choices[0].message.content.length > 0);
  });
});

// Redis clients retry forever by design; exit once tests are done.
after(async () => { await new Promise((r) => setTimeout(r, 300)); process.exit(0); });
