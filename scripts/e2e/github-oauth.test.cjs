// Drives GitHub sign-in through the gateway against scripts/e2e/mock-github.js.
// Needs the native stack (start-native-stack.sh) with auth started using
// GITHUB_* env pointing at the mock (see docs/e2e-verification.md).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const GW = process.env.GW || 'http://127.0.0.1:3000/api/v1';
const uniq = Date.now() % 100000;

const noFollow = (url, init = {}) => fetch(url, { ...init, redirect: 'manual' });
async function signIn(code) {
  const r = await noFollow(`${GW}/auth/github/login`);
  assert.equal(r.status, 302);
  const loc = new URL(r.headers.get('location'));
  assert.equal(loc.searchParams.get('client_id'), 'test-client');
  assert.match(loc.searchParams.get('scope'), /repo/);
  const state = loc.searchParams.get('state');
  const cb = await noFollow(`${GW}/auth/github/callback?code=${encodeURIComponent(code)}&state=${state}`);
  return { cb, state };
}
const exchange = (code) => fetch(`${GW}/auth/github/exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });

test('config reports enabled', async () => {
  const j = await (await fetch(`${GW}/auth/github/config`)).json();
  assert.equal(j.data.enabled, true);
});

test('full sign-in: login -> callback -> exchange -> tokens usable on a protected route', async () => {
  const { cb } = await signIn(`u:${uniq}1:Octo-Cat:octo${uniq}@example.com:1`);
  assert.equal(cb.status, 302);
  const loc = new URL(cb.headers.get('location'));
  assert.equal(loc.pathname, '/auth/github/callback');
  const code = loc.searchParams.get('code');
  assert.ok(code && code.length >= 32);
  const ex = await exchange(code);
  assert.equal(ex.status, 200);
  const j = await ex.json();
  assert.equal(j.data.user.username.startsWith('OctoCat'), true);
  assert.equal(JSON.stringify(j).includes('gho_'), false, 'GitHub token must never reach the client');
  assert.equal(JSON.stringify(j).includes('encrypted'), false);
  const models = await fetch(`${GW}/models`, { headers: { Authorization: `Bearer ${j.data.tokens.accessToken}` } });
  assert.equal(models.status, 200);
  // one-time code cannot be replayed
  assert.equal((await exchange(code)).status, 401);
});

test('same GitHub identity signs in again to the same user (no duplicate)', async () => {
  const c = `u:${uniq}2:repeat${uniq}:rep${uniq}@example.com:1`;
  const a = await (await exchange(new URL((await signIn(c)).cb.headers.get('location')).searchParams.get('code'))).json();
  const b = await (await exchange(new URL((await signIn(c)).cb.headers.get('location')).searchParams.get('code'))).json();
  assert.equal(a.data.user.id, b.data.user.id);
});

test('invalid or reused state is rejected', async () => {
  const bad = await noFollow(`${GW}/auth/github/callback?code=u:1:x:x@x.io:1&state=deadbeef`);
  assert.match(bad.headers.get('location'), /github_error=INVALID_STATE/);
  const { state } = await signIn(`u:${uniq}3:state${uniq}:st${uniq}@example.com:1`);
  const replay = await noFollow(`${GW}/auth/github/callback?code=u:${uniq}3:state${uniq}:st${uniq}@example.com:1&state=${state}`);
  assert.match(replay.headers.get('location'), /github_error=INVALID_STATE/);
});

test('GitHub denial and token-exchange failure redirect with an error, never crash', async () => {
  const denied = await noFollow(`${GW}/auth/github/callback?error=access_denied`);
  assert.match(denied.headers.get('location'), /github_error=ACCESS_DENIED/);
  const { cb } = await signIn('garbage-code');
  assert.match(cb.headers.get('location'), /github_error=TOKEN_EXCHANGE_FAILED/);
});

test('existing password account links only when GitHub email is verified', async () => {
  const email = `link${uniq}@example.com`;
  const reg = await (await fetch(`${GW}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, username: `linker${uniq}`, password: 'Link-Passw0rd!9' }) })).json();
  assert.ok(reg.success, JSON.stringify(reg));
  // unverified email: must NOT take over the existing account
  const un = await exchange(new URL((await signIn(`u:${uniq}4:evil${uniq}:${email}:0`)).cb.headers.get('location')).searchParams.get('code'));
  const unj = await un.json();
  assert.notEqual(unj.data.user.id, reg.data.user.id);
  // verified email: links to the existing account
  const ok = await (await exchange(new URL((await signIn(`u:${uniq}5:real${uniq}:${email}:1`)).cb.headers.get('location')).searchParams.get('code'))).json();
  assert.equal(ok.data.user.id, reg.data.user.id);
});

test('exchange with garbage code gives 401', async () => {
  assert.equal((await exchange('nope')).status, 401);
});

test.after(() => setTimeout(() => process.exit(0), 200));
