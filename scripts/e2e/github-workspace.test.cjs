// Drives the GitHub workspace read endpoints through the gateway against
// scripts/e2e/mock-github.js. Needs the native stack with auth started using
// GITHUB_* env pointing at the mock (see docs/e2e-verification.md).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const GW = process.env.GW || 'http://127.0.0.1:3000/api/v1';
const uniq = Date.now() % 100000;

async function signIn(code) {
  const r = await fetch(`${GW}/auth/github/login`, { redirect: 'manual' });
  const state = new URL(r.headers.get('location')).searchParams.get('state');
  const cb = await fetch(`${GW}/auth/github/callback?code=${encodeURIComponent(code)}&state=${state}`, { redirect: 'manual' });
  const oneTime = new URL(cb.headers.get('location')).searchParams.get('code');
  const ex = await fetch(`${GW}/auth/github/exchange`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: oneTime })
  });
  const j = await ex.json();
  return j.data.tokens.accessToken;
}

test('workspace: repos -> branches -> tree -> file read', async () => {
  const token = await signIn(`u:${uniq}9:octows:ws${uniq}@example.com:1`);
  const auth = { Authorization: `Bearer ${token}` };

  const repos = await (await fetch(`${GW}/auth/github/workspace/repos`, { headers: auth })).json();
  assert.equal(repos.success, true);
  assert.equal(repos.data.repos[0].fullName, 'octows/demo-app');
  assert.equal(repos.data.repos[0].defaultBranch, 'main');

  const branches = await (await fetch(`${GW}/auth/github/workspace/repos/octows/demo-app/branches`, { headers: auth })).json();
  assert.equal(branches.data.branches[0].name, 'main');
  assert.equal(branches.data.branches[0].protected, true);

  const root = await (await fetch(`${GW}/auth/github/workspace/repos/octows/demo-app/contents`, { headers: auth })).json();
  assert.deepEqual(root.data.entries ? root.data.entries.map((e) => e.name) : root.data.map((e) => e.name), ['src', 'README.md']);

  const file = await (await fetch(`${GW}/auth/github/workspace/repos/octows/demo-app/contents?path=README.md&type=file`, { headers: auth })).json();
  assert.equal(file.data.file.content, '# demo readme');
  // the GitHub token must never appear in any response
  assert.equal(JSON.stringify({ repos, branches, root, file }).includes('gho_'), false);
});

test('workspace: rejects unauthenticated requests', async () => {
  const res = await fetch(`${GW}/auth/github/workspace/repos`);
  assert.equal(res.status, 401);
});

test.after(() => setTimeout(() => process.exit(0), 200));
