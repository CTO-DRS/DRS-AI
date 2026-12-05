// Drives POST /auth/firebase through the gateway. The auth service runs with
// FIREBASE_AUTH_EMULATOR_HOST set, which makes firebase-admin accept unsigned
// ID tokens (the same contract the Firebase Auth emulator uses) - so the test
// mints unsigned JWTs locally and needs no network or real Firebase project.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const GW = process.env.GW || 'http://127.0.0.1:3000/api/v1';
const PID = process.env.FIREBASE_PROJECT_ID || 'demo-project';
const uniq = Date.now() % 100000;

function mintIdToken({ sub, email, verified = true, exp = Math.floor(Date.now() / 1000) + 3600 }) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const payload = {
    iss: `https://securetoken.google.com/${PID}`,
    aud: PID,
    auth_time: Math.floor(Date.now() / 1000) - 10,
    sub,
    iat: Math.floor(Date.now() / 1000) - 10,
    exp,
    email,
    email_verified: verified,
    firebase: { sign_in_provider: 'google.com', identities: { 'google.com': [sub] } }
  };
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.`;
}

test('firebase: verified Google token signs in and links on repeat', async () => {
  const sub = `fb-${uniq}`;
  const email = `fb${uniq}@example.com`;

  const r1 = await fetch(`${GW}/auth/firebase`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: mintIdToken({ sub, email }) })
  });
  const j1 = await r1.json();
  assert.equal(r1.status, 200);
  assert.equal(j1.success, true);
  assert.equal(j1.data.user.email, email);
  assert.ok(j1.data.tokens.accessToken);

  // second sign-in resolves the same user through the linked firebase account
  const r2 = await fetch(`${GW}/auth/firebase`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: mintIdToken({ sub, email }) })
  });
  const j2 = await r2.json();
  assert.equal(j2.data.user.id, j1.data.user.id);
});

test('firebase: unverified email is rejected', async () => {
  const r = await fetch(`${GW}/auth/firebase`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: mintIdToken({ sub: `fb-x${uniq}`, email: `fbx${uniq}@example.com`, verified: false }) })
  });
  const j = await r.json();
  assert.equal(r.status, 401);
  assert.equal(j.error.code, 'EMAIL_UNVERIFIED');
});

test('firebase: garbage token is rejected', async () => {
  const r = await fetch(`${GW}/auth/firebase`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: 'garbage.token.value' })
  });
  assert.equal(r.status, 401);
});

test('firebase: config endpoint reports enabled with client config', async () => {
  const r = await fetch(`${GW}/auth/firebase/config`);
  const j = await r.json();
  assert.equal(j.success, true);
  assert.equal(j.data.enabled, true);
  assert.equal(j.data.projectId, PID);
});

test.after(() => setTimeout(() => process.exit(0), 200));
