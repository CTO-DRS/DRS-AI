// Gateway smoke tests — run with `npm test` (builds dist first).
// Uses an unreachable Redis on purpose: the gateway must degrade, not hang.
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6390';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'smoke-test-secret';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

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

test('GET /health reports degraded when Redis is down (does not hang)', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.service, 'gateway');
    assert.equal(body.status, 'degraded');
    assert.equal(body.checks.redis, 'disconnected');
  });
});

test('GET /api/status returns the platform status envelope', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/status`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.name, 'DRS AI Platform');
    assert.equal(body.data.status, 'operational');
  });
});

test('responses carry helmet security headers', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/status`);
    assert.ok(res.headers.get('content-security-policy'), 'CSP header present');
    assert.equal(res.headers.get('x-powered-by'), null, 'X-Powered-By hidden');
  });
});

test('unknown routes return 404, not a crash', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/no-such-route`);
    assert.equal(res.status, 404);
  });
});

test('signed token missing identity claims gets 401, not a process crash', async () => {
  await withServer(async (base) => {
    const bad = jwt.sign({ email: 'no-claims@test.local' }, 'smoke-test-secret', { expiresIn: '5m' });
    const res = await fetch(`${base}/api/v1/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bad}` },
      body: JSON.stringify({ model: 'm', messages: [] }),
    });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.error.code, 'INVALID_TOKEN');
  });
});

test('chat without a token gets 401 UNAUTHORIZED', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/v1/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'm', messages: [] }),
    });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.error.code, 'UNAUTHORIZED');
  });
});

// Redis clients retry forever by design; exit once tests are done.
after(async () => { await new Promise((r) => setTimeout(r, 300)); process.exit(0); });
