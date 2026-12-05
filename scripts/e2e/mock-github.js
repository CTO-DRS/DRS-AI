// Minimal mock of GitHub's OAuth + API endpoints used by the auth service.
// Users are chosen by the `code` value: code "u:<id>:<login>:<email|none>:<verified 0|1>".
// Holds in-memory per-repo state (branches + files) so write flows (branch,
// commit, PR) can be exercised end to end.
const http = require('http');
const crypto = require('crypto');

const sha = () => crypto.randomBytes(20).toString('hex');
// repos: key `${login}/${repo}` -> { branches: Map(name->sha), files: Map(branch->Map(path->{content, sha})), pulls: [] }
const store = new Map();
function repoStore(key) {
  if (!store.has(key)) {
    const files = new Map();
    files.set('main', new Map([
      ['README.md', { content: '# demo readme', sha: sha() }],
      ['src/index.ts', { content: 'export const x = 1;', sha: sha() }]
    ]));
    store.set(key, {
      branches: new Map([['main', sha()], ['dev', sha()]]),
      files,
      pulls: []
    });
  }
  return store.get(key);
}

http.createServer((req, res) => {
  const send = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/login/oauth/authorize')) {
      const code = process.env.MOCK_USER || 'u:42:OctoDemo:octo-demo@example.com:1';
      const dest = `${u.searchParams.get('redirect_uri')}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(u.searchParams.get('state') || '')}`;
      res.writeHead(302, { location: dest });
      return res.end();
    }
    if (u.pathname.startsWith('/login/oauth/access_token')) {
      const { code } = JSON.parse(body || '{}');
      if (!code || !code.startsWith('u:')) return send({ error: 'bad_verification_code' });
      return send({ access_token: 'gho_mock_' + Buffer.from(code).toString('hex'), scope: 'read:user,user:email,repo', token_type: 'bearer' });
    }
    const tok = (req.headers.authorization || '').replace('Bearer gho_mock_', '');
    if (!tok) return send({ message: 'Bad credentials' }, 401);
    const [, id, login, email, verified] = Buffer.from(tok, 'hex').toString().split(':');
    if (u.pathname === '/user') return send({ id: Number(id), login, avatar_url: 'https://example.invalid/a.png' });
    if (u.pathname === '/user/emails') return send(email === 'none' ? [] : [{ email, primary: true, verified: verified === '1' }]);
    if (u.pathname.startsWith('/user/repos')) {
      return send([
        { id: 1001, name: 'demo-app', full_name: `${login}/demo-app`, private: false, default_branch: 'main', description: 'Demo app', updated_at: '2026-12-01T00:00:00Z', language: 'TypeScript' },
        { id: 1002, name: 'notes', full_name: `${login}/notes`, private: true, default_branch: 'main', description: null, updated_at: '2026-11-20T00:00:00Z', language: null }
      ]);
    }
    const repoM = u.pathname.match(/^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/);
    if (repoM) {
      const [, owner, repo, rest = ''] = repoM;
      const st = repoStore(`${owner}/${repo}`);
      if (!rest) return send({ full_name: `${owner}/${repo}`, default_branch: 'main' });
      if (rest.startsWith('/branches')) {
        return send([...st.branches.entries()].map(([name, s]) => ({ name, commit: { sha: s }, protected: name === 'main' })));
      }
      const refM = rest.match(/^\/git\/ref\/heads\/(.+)$/);
      if (refM && req.method === 'GET') {
        const b = decodeURIComponent(refM[1]);
        if (!st.branches.has(b)) return send({ message: 'Not Found' }, 404);
        return send({ ref: `refs/heads/${b}`, object: { sha: st.branches.get(b), type: 'commit' } });
      }
      if (rest === '/git/refs' && req.method === 'POST') {
        const { ref, sha: s } = JSON.parse(body || '{}');
        const name = String(ref || '').replace('refs/heads/', '');
        if (st.branches.has(name)) return send({ message: 'Reference already exists' }, 422);
        st.branches.set(name, s);
        const baseFiles = [...st.files.entries()].find(([, f]) => [...f.values()].length) || [];
        st.files.set(name, new Map(baseFiles[1] || []));
        return send({ ref, object: { sha: s, type: 'commit' } }, 201);
      }
      const contentsM = rest.match(/^\/contents\/?(.*)$/);
      if (contentsM) {
        const p = decodeURIComponent(contentsM[1] || '');
        const ref = u.searchParams.get('ref') || 'main';
        if (req.method === 'PUT') {
          const payload = JSON.parse(body || '{}');
          const branch = payload.branch || 'main';
          if (!st.branches.has(branch)) return send({ message: 'Branch not found' }, 404);
          const files = st.files.get(branch) || new Map();
          const existing = files.get(p);
          if (existing && payload.sha !== existing.sha) return send({ message: 'sha mismatch' }, 422);
          const newSha = sha();
          files.set(p, { content: Buffer.from(payload.content || '', 'base64').toString('utf8'), sha: newSha });
          st.files.set(branch, files);
          return send({ content: { path: p, sha: newSha }, commit: { sha: sha() } }, existing ? 200 : 201);
        }
        const files = st.files.get(ref) || st.files.get('main');
        if (!p) {
          const entries = [
            { name: 'src', path: 'src', type: 'dir', size: 0, sha: 'd1' },
            ...[...files.keys()].filter((k) => !k.includes('/')).map((k) => ({ name: k, path: k, type: 'file', size: files.get(k).content.length, sha: files.get(k).sha }))
          ];
          return send(entries);
        }
        const prefix = p + '/';
        const children = [...files.keys()].filter((k) => k.startsWith(prefix));
        if (children.length) {
          return send(children.map((k) => ({ name: k.slice(prefix.length), path: k, type: 'file', size: files.get(k).content.length, sha: files.get(k).sha })));
        }
        const f = files.get(p);
        if (!f) return send({ message: 'Not Found' }, 404);
        return send({ name: p.split('/').pop(), path: p, type: 'file', size: f.content.length, sha: f.sha, content: Buffer.from(f.content).toString('base64') });
      }
      if (rest === '/pulls' && req.method === 'POST') {
        const payload = JSON.parse(body || '{}');
        const pr = { number: st.pulls.length + 1, html_url: `https://github.example.invalid/${owner}/${repo}/pull/${st.pulls.length + 1}`, state: 'open', title: payload.title, head: payload.head, base: payload.base };
        st.pulls.push(pr);
        return send(pr, 201);
      }
    }
    send({ message: 'Not Found' }, 404);
  });
}).listen(process.env.PORT || 4300, '127.0.0.1', () => console.log('mock github up'));
