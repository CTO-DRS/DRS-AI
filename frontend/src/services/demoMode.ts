/**
 * Demo mode (VITE_DEMO_MODE=true): the static build runs with no backend at
 * all. Every API call is answered locally with canned, clearly-marked demo
 * data, so visitors can click through the full UI. Nothing is persisted and
 * no model is contacted. Used for the public Vercel demo deployment.
 */
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios';

export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

const demoUser = {
  id: 'demo-user',
  email: 'demo@drs.local',
  username: 'demo',
  firstName: 'Demo',
  lastName: 'User',
  role: 'admin'
};

const demoTokens = { accessToken: 'demo-token', refreshToken: 'demo-token' };

const demoModel = {
  id: 'demo-assistant',
  name: 'demo-assistant',
  description: 'Built-in demo responder - no local model required',
  size: 0,
  parameters: '0B',
  quantization: 'none',
  family: 'demo',
  capabilities: { chat: true, code: false, reasoning: false, vision: false, embedding: false }
};

const demoAnswer = (messages: Array<{ role: string; content: string }>): string => {
  const lastUser = [...(messages || [])].reverse().find((m) => m.role === 'user');
  const q = (lastUser?.content || '').trim();
  const preview = q.length > 120 ? `${q.slice(0, 120)}...` : q;
  return [
    `I'm running in demo mode, so this answer is generated in your browser without a model.`,
    preview ? `\n\nYou asked: "${preview}"` : '',
    `\n\nTo chat with a real model, deploy the full stack with docker compose and pull a model from the Models page.`
  ].join('');
};

const ok = (config: InternalAxiosRequestConfig, data: unknown): AxiosResponse => ({
  data: { success: true, data },
  status: 200,
  statusText: 'OK',
  headers: {},
  config
});

/** Axios adapter that answers the API surface locally in demo mode. */
export function demoAdapter(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  const url = config.url || '';
  const body = (() => {
    try { return typeof config.data === 'string' ? JSON.parse(config.data) : (config.data || {}); } catch { return {}; }
  })();

  if (url.startsWith('/auth/login') || url.startsWith('/auth/register')) return Promise.resolve(ok(config, { user: demoUser, tokens: demoTokens }));
  if (url.startsWith('/auth/github/config') || url.startsWith('/auth/firebase/config')) return Promise.resolve(ok(config, { enabled: true }));
  if (url.startsWith('/auth/github/exchange') || url.startsWith('/auth/firebase')) return Promise.resolve(ok(config, { user: demoUser, tokens: demoTokens }));
  if (url.startsWith('/auth/refresh')) return Promise.resolve(ok(config, { tokens: demoTokens }));
  if (url.startsWith('/auth/me')) return Promise.resolve(ok(config, { user: demoUser }));

  // GitHub workspace, answered with a canned demo repository so the workspace
  // page works in the static demo.
  const demoTree = [
    { name: 'README.md', path: 'README.md', type: 'file', sha: 'demo', size: 220 },
    { name: 'src', path: 'src', type: 'dir', sha: 'demo', size: 0 },
    { name: 'index.ts', path: 'src/index.ts', type: 'file', sha: 'demo', size: 340 },
    { name: 'app.ts', path: 'src/app.ts', type: 'file', sha: 'demo', size: 180 }
  ];
  const demoFile = (path: string) => ({
    file: {
      path,
      content: `// ${path} (demo content)\n// In a connected deployment this file comes from the linked GitHub account.\nexport const demo = true;\n`,
      truncated: false
    }
  });
  if (url.endsWith('/workspace/repos')) return Promise.resolve(ok(config, { repos: [{ id: 1, name: 'demo-app', fullName: 'octodemo/demo-app', private: false, defaultBranch: 'main', description: 'Demo repository (demo mode - connect GitHub for your real repos)', language: 'TypeScript', updatedAt: new Date().toISOString() }] }));
  if (url.includes('/workspace/repos/') && url.endsWith('/branches')) return Promise.resolve(ok(config, { branches: [{ name: 'main', sha: 'demo', protected: true }] }));
  if (url.includes('/workspace/repos/') && url.endsWith('/pulls')) return Promise.resolve(ok(config, { pullRequest: { number: 1, url: 'https://github.com/octodemo/demo-app/pull/1', title: body.title || 'Demo pull request' } }));
  if (url.includes('/workspace/repos/') && url.includes('/contents')) {
    if (config.method === 'put') return Promise.resolve(ok(config, { commit: { sha: 'demo', message: body.message || 'demo commit' }, path: body.path }));
    const filePath = (config.params && config.params.path) as string | undefined;
    const isDir = !filePath || filePath === '' || filePath.endsWith('/') || demoTree.some((e) => e.path.startsWith(`${filePath}/`));
    if (!isDir && filePath) return Promise.resolve(ok(config, demoFile(filePath)));
    const depth = filePath ? filePath.split('/').filter(Boolean).length : 0;
    return Promise.resolve(ok(config, { entries: demoTree.filter((e) => e.path.split('/').length - 1 === depth && (!filePath || e.path.startsWith(filePath))) }));
  }
  if (url.includes('/workspace/repos/') && config.method === 'post' && url.endsWith('/branches')) return Promise.resolve(ok(config, { branch: { name: body.name || 'drs-ai/demo', sha: 'demo' } }));
  if (url.startsWith('/models/pull') || (url.startsWith('/models/') && config.method === 'delete')) return Promise.resolve(ok(config, {}));
  if (url.startsWith('/models')) return Promise.resolve(ok(config, { models: [demoModel], pulling: {}, demo: true }));
  if (url.startsWith('/chat')) return Promise.resolve(ok(config, { model: body.model || 'demo-assistant', message: { role: 'assistant', content: demoAnswer(body.messages || []) }, done: true }));
  if (url.startsWith('/memory/conversations')) return Promise.resolve(ok(config, { conversations: [{ id: 'demo-conv', title: 'Demo conversation', updatedAt: new Date().toISOString() }], messages: [] }));
  if (url.startsWith('/memory/prompts')) return Promise.resolve(ok(config, { prompts: [{ id: 'demo-prompt', name: 'Summarize', template: 'Summarize: {{text}}', description: 'Quick summary', variables: ['text'] }], rendered: '' }));
  if (url.startsWith('/files')) return Promise.resolve(ok(config, { files: [], processed: { text: '', metadata: {} } }));
  if (url.startsWith('/voice/capabilities')) return Promise.resolve(ok(config, { serverStt: false, serverTts: false }));
  if (url.startsWith('/admin')) return Promise.resolve(ok(config, { users: [], stats: {}, activity: [], health: {} }));
  if (url.startsWith('/agents') || url.startsWith('/teams') || url.startsWith('/approvals') || url.startsWith('/mcp') || url.startsWith('/skills') || url.startsWith('/knowledge') || url.startsWith('/agent-tools') || url.startsWith('/projects')) return Promise.resolve(ok(config, { agents: [], teams: [], approvals: [], servers: [], skills: [], docs: [], results: [], tools: [], projects: [] }));

  return Promise.resolve(ok(config, {}));
}

/** Simulated streaming chat for demo mode (Ollama-style SSE chunks). */
export function demoStreamChat(
  body: { model: string; messages: Array<{ role: string; content: string }> },
  onChunk: (data: { model?: string; message?: { role?: string; content?: string }; done?: boolean }) => void,
  onDone?: () => void
): () => void {
  const words = demoAnswer(body.messages).split(/(\s+)/);
  let i = 0;
  let cancelled = false;
  const tick = () => {
    if (cancelled) return;
    if (i >= words.length) {
      onChunk({ model: body.model, message: { role: 'assistant', content: '' }, done: true });
      onDone?.();
      return;
    }
    onChunk({ model: body.model, message: { role: 'assistant', content: words[i] }, done: false });
    i += 1;
    setTimeout(tick, 25);
  };
  tick();
  return () => { cancelled = true; };
}
