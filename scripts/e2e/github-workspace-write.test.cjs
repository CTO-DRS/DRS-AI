// Drives the GitHub workspace WRITE endpoints through the gateway against
// scripts/e2e/mock-github.js (branch -> commit -> PR). Needs the native stack
// with auth started using GITHUB_* env pointing at the mock.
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

test('workspace write: branch -> upsert -> PR, and main is write-protected', async () => {
  const login = `octow${uniq}`;
  const token = await signIn(`u:${uniq}7:${login}:w${uniq}@example.com:1`);
  const auth = { Authorization: `Bearer ${token}`, 'content-type': 'application/json' };

  // 1. create drs-ai/<slug> branch from default branch
  const slug = `fix-${uniq}`;
  const br = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/branches`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ slug })
  })).json();
  assert.equal(br.success, true);
  assert.equal(br.data.branch, `drs-ai/${slug}`);
  assert.equal(br.data.created, true);
  const branch = br.data.branch;

  // creating again returns the existing branch
  const br2 = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/branches`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ slug })
  })).json();
  assert.equal(br2.data.created, false);

  // 2. update README.md on the workspace branch (sha resolved server side)
  const up = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/contents`, {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ path: 'README.md', content: '# updated by saqr', message: 'docs: update readme', branch })
  })).json();
  assert.equal(up.success, true);
  assert.ok(up.data.commitSha);

  // 3. read it back on the branch; main is untouched
  const readBack = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/contents?path=README.md&type=file&ref=${branch}`, { headers: auth })).json();
  assert.equal(readBack.data.file.content, '# updated by saqr');
  const mainRead = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/contents?path=README.md&type=file&ref=main`, { headers: auth })).json();
  assert.equal(mainRead.data.file.content, '# demo readme');

  // 4. create a brand new file on the branch
  const nf = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/contents`, {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ path: 'src/new.ts', content: 'export const y = 2;', message: 'feat: add new.ts', branch })
  })).json();
  assert.equal(nf.success, true);

  // 5. writes to main are refused before touching GitHub
  const bad = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/contents`, {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ path: 'README.md', content: 'x', message: 'x', branch: 'main' })
  })).json();
  assert.equal(bad.success, false);
  assert.equal(bad.error.code, 'BRANCH_NOT_ALLOWED');

  // 6. open a PR from the workspace branch to main
  const pr = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/pulls`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ title: 'Saqr: update readme', head: branch, base: 'main' })
  })).json();
  assert.equal(pr.success, true);
  assert.equal(pr.data.pullRequest.head, branch);
  assert.ok(pr.data.pullRequest.url.includes('/pull/'));

  // 7. PRs from non-workspace branches are refused
  const badPr = await (await fetch(`${GW}/auth/github/workspace/repos/${login}/demo-app/pulls`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ title: 'x', head: 'dev', base: 'main' })
  })).json();
  assert.equal(badPr.error.code, 'BRANCH_NOT_ALLOWED');
});

test('workspace write: unauthenticated is 401', async () => {
  const r = await fetch(`${GW}/auth/github/workspace/repos/a/b/branches`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ slug: 'x' })
  });
  assert.equal(r.status, 401);
});

test.after(() => setTimeout(() => process.exit(0), 200));
