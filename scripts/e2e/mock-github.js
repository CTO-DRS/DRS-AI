// Minimal mock of GitHub's OAuth + API endpoints used by the auth service.
// Users are chosen by the `code` value: code "u:<id>:<login>:<email|none>:<verified 0|1>".
const http = require('http');
http.createServer((req, res) => {
  const send = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.url.startsWith('/login/oauth/authorize')) {
      // Browser entry point: GitHub would show a consent screen; the mock just
      // bounces straight back with a code for the demo user.
      const q = new URL(req.url, 'http://x').searchParams;
      const code = process.env.MOCK_USER || 'u:42:OctoDemo:octo-demo@example.com:1';
      const dest = `${q.get('redirect_uri')}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(q.get('state') || '')}`;
      res.writeHead(302, { location: dest });
      return res.end();
    }
    if (req.url.startsWith('/login/oauth/access_token')) {
      const { code } = JSON.parse(body || '{}');
      if (!code || !code.startsWith('u:')) return send({ error: 'bad_verification_code' });
      return send({ access_token: 'gho_mock_' + Buffer.from(code).toString('hex'), scope: 'read:user,user:email,repo', token_type: 'bearer' });
    }
    const tok = (req.headers.authorization || '').replace('Bearer gho_mock_', '');
    if (!tok) return send({ message: 'Bad credentials' }, 401);
    const [, id, login, email, verified] = Buffer.from(tok, 'hex').toString().split(':');
    if (req.url === '/user') return send({ id: Number(id), login, avatar_url: 'https://example.invalid/a.png' });
    if (req.url === '/user/emails') return send(email === 'none' ? [] : [{ email, primary: true, verified: verified === '1' }]);
    if (req.url.startsWith('/user/repos')) {
      return send([
        { id: 1001, name: 'demo-app', full_name: `${login}/demo-app`, private: false, default_branch: 'main', description: 'Demo app', updated_at: '2026-12-01T00:00:00Z', language: 'TypeScript' },
        { id: 1002, name: 'notes', full_name: `${login}/notes`, private: true, default_branch: 'main', description: null, updated_at: '2026-11-20T00:00:00Z', language: null }
      ]);
    }
    const branchesM = req.url.match(/^\/repos\/([^/]+)\/([^/]+)\/branches/);
    if (branchesM) {
      return send([
        { name: 'main', commit: { sha: 'abc123main' }, protected: true },
        { name: 'dev', commit: { sha: 'def456dev' }, protected: false }
      ]);
    }
    const contentsM = req.url.match(/^\/repos\/([^/]+)\/([^/]+)\/contents\/?([^?]*)/);
    if (contentsM) {
      const p = decodeURIComponent(contentsM[3] || '');
      if (p === '' || p === 'src') {
        const entries = p === '' ? [
          { name: 'src', path: 'src', type: 'dir', size: 0, sha: 'd1' },
          { name: 'README.md', path: 'README.md', type: 'file', size: 12, sha: 'f1' }
        ] : [
          { name: 'index.ts', path: 'src/index.ts', type: 'file', size: 18, sha: 'f2' }
        ];
        return send(entries);
      }
      const text = p === 'README.md' ? '# demo readme' : 'export const x = 1;';
      return send({ name: p.split('/').pop(), path: p, type: 'file', size: text.length, sha: 'f9', content: Buffer.from(text).toString('base64') });
    }
    send({ message: 'Not Found' }, 404);
  });
}).listen(process.env.PORT || 4300, '127.0.0.1', () => console.log('mock github up'));
