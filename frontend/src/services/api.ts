import axios from 'axios';
import { getApiUrl } from './apiUrl';
import { DEMO_MODE, demoAdapter } from './demoMode';

// Shared base URL — runtime-configurable (see apiUrl.ts). Consumers that need
// the raw URL (SSE fetch, WebSocket derivation) should call getApiUrl().
export { getApiUrl } from './apiUrl';

const api = axios.create({
  baseURL: getApiUrl(),
  headers: {
    'Content-Type': 'application/json'
  }
});

if (DEMO_MODE) {
  api.defaults.adapter = demoAdapter;
}

api.interceptors.request.use((config) => {
  const tokens = localStorage.getItem('tokens');
  if (tokens) {
    const { accessToken } = JSON.parse(tokens);
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('tokens');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Helper: unwrap the standard {success, data} envelope
export const unwrap = <T = unknown>(response: { data?: unknown }): T => {
  const data = response.data as { data?: T } | undefined;
  return (data?.data ?? data) as T;
};

export const authService = {
  login: (email: string, password: string, twoFactorCode?: string) =>
    api.post('/auth/login', { email, password, twoFactorCode }),
  register: (data: { email: string; username: string; password: string; firstName?: string; lastName?: string }) =>
    api.post('/auth/register', data),
  logout: () => api.post('/auth/logout'),
  refreshToken: (refreshToken: string) =>
    api.post('/auth/refresh', { refreshToken }),
  getMe: () => api.get('/auth/me').then(r => r.data.data.user),
  setup2FA: () => api.post('/auth/2fa/setup'),
  verify2FA: (code: string) => api.post('/auth/2fa/verify', { code }),
  githubConfig: () => api.get('/auth/github/config'),
  githubExchange: (code: string) => api.post('/auth/github/exchange', { code }),
  firebaseConfig: () => api.get('/auth/firebase/config'),
  firebaseLogin: (idToken: string) => api.post('/auth/firebase', { idToken })
};

// GitHub workspace (read): repos, branches, tree, file contents.
export const workspaceService = {
  listRepos: () => api.get('/auth/github/workspace/repos'),
  listBranches: (owner: string, repo: string) =>
    api.get(`/auth/github/workspace/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`),
  listContents: (owner: string, repo: string, path: string, ref?: string) =>
    api.get(`/auth/github/workspace/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents`, {
      params: { path, ref }
    }),
  readFile: (owner: string, repo: string, path: string, ref?: string) =>
    api.get(`/auth/github/workspace/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents`, {
      params: { path, ref, type: 'file' }
    }),
  createBranch: (owner: string, repo: string, slug: string, fromBranch?: string) =>
    api.post(`/auth/github/workspace/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`, {
      slug,
      ...(fromBranch ? { fromBranch } : {})
    }),
  upsertFile: (owner: string, repo: string, data: { path: string; content: string; message: string; branch: string }) =>
    api.put(`/auth/github/workspace/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents`, data),
  createPullRequest: (owner: string, repo: string, data: { title: string; body?: string; head: string; base: string }) =>
    api.post(`/auth/github/workspace/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`, data)
};

export const chatService = {
  getModels: () => api.get('/models'),
  pullModel: (name: string) => api.post('/models/pull', { name }),
  deleteModel: (name: string) => api.delete(`/models/${encodeURIComponent(name)}`),
  getConversations: () => api.get('/memory/conversations'),
  getConversation: (id: string) => api.get(`/memory/conversations/${id}`),
  createConversation: () => api.post('/memory/conversations', {}),
  deleteConversation: (id: string) => api.delete(`/memory/conversations/${id}`),
  sendMessage: (content: string, model: string, conversationId?: string) =>
    api.post('/chat', {
      model,
      messages: [{ role: 'user', content }],
      conversationId
    }),
  generate: (prompt: string, model: string) =>
    api.post('/chat/generate', { model, prompt })
};

export const fileService = {
  upload: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/files/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  list: () => api.get('/files'),
  remove: (fileId: string) => api.delete(`/files/${fileId}`),
  process: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/files/process', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  }
};

export const voiceService = {
  capabilities: () => api.get('/voice/capabilities'),
  transcribe: (audioBlob: Blob, language?: string) => {
    const formData = new FormData();
    formData.append('audio', audioBlob);
    if (language) formData.append('language', language);
    return api.post('/voice/stt', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  synthesize: (text: string, voice?: string) =>
    api.post('/voice/tts', { text, voice }, { responseType: 'blob' })
};

export const adminService = {
  getStats: () => api.get('/admin/stats'),
  getHealth: () => api.get('/admin/health'),
  getActivity: () => api.get('/admin/activity'),
  getUsers: () => api.get('/admin/users'),
  updateUser: (id: string, data: Record<string, unknown>) => api.patch(`/admin/users/${id}`, data)
};

/** Agent Teams / HITL approvals / MCP — orchestrator v2 via gateway proxy. */
export const agentsService = {
  listAgents: () => api.get('/agents'),
  listTeams: () => api.get('/teams'),
  createTeam: (data: {
    name: string;
    description?: string;
    agentIds: string[];
    strategy?: string;
    maxRounds?: number;
  }) => api.post('/teams', data),
  deleteTeam: (id: string) => api.delete(`/teams/${id}`),
  runTeam: (
    id: string,
    input: string,
    options?: { maxRounds?: number; useMemory?: boolean; useWebSearch?: boolean; jsonOutput?: boolean }
  ) => api.post(`/teams/${id}/run`, { input, ...options }),
  listTeamRuns: (id: string) => api.get(`/teams/${id}/runs`),
  getRun: (runId: string) => api.get(`/teams/runs/${runId}`),
  stopRun: (runId: string) => api.post(`/teams/runs/${runId}/stop`, {}),
  listApprovals: (status?: string) =>
    api.get('/approvals', { params: status ? { status } : undefined }),
  approve: (id: string) => api.post(`/approvals/${id}/approve`, {}),
  reject: (id: string, reason?: string) => api.post(`/approvals/${id}/reject`, { reason }),
  listMcpServers: () => api.get('/mcp/servers'),
  addMcpServer: (data: { name: string; transport: string; command?: string; url?: string }) =>
    api.post('/mcp/servers', data),
  testMcpServer: (id: string) => api.post(`/mcp/servers/${id}/test`, {}),
  deleteMcpServer: (id: string) => api.delete(`/mcp/servers/${id}`),
  listMcpTools: (id: string) => api.get(`/mcp/servers/${id}/tools`)
};

/** A2A (Agent-to-Agent) protocol — orchestrator v2 via gateway proxy. */
export const a2aService = {
  listAgents: () => api.get('/a2a/agents'),
  registerAgent: (data: { name: string; endpoint: string; description?: string }) =>
    api.post('/a2a/agents', data),
  probeAgent: (id: string) => api.post(`/a2a/agents/${id}/probe`, {}),
  toggleAgent: (id: string, enabled: boolean) => api.post(`/a2a/agents/${id}/toggle`, { enabled }),
  deleteAgent: (id: string) => api.delete(`/a2a/agents/${id}`),
  sendMessage: (agentId: string, text: string, contextId?: string) =>
    api.post('/a2a/message', { agentId, text, contextId }),
  listTeams: () => api.get('/a2a/teams'),
  delegateToTeam: (teamId: string, text: string, useMemory = true) =>
    api.post('/a2a/inbox', { teamId, text, useMemory })
};

/** Agent knowledge memory (ingest + BM25 retrieval) — orchestrator via gateway. */
export const knowledgeService = {
  ingest: (data: { title: string; content: string; source?: string }) =>
    api.post('/knowledge/documents', data),
  upload: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/knowledge/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  list: () => api.get('/knowledge/documents'),
  get: (id: string) => api.get(`/knowledge/documents/${id}`),
  toggle: (id: string, enabled: boolean) =>
    api.post(`/knowledge/documents/${id}/toggle`, { enabled }),
  delete: (id: string) => api.delete(`/knowledge/documents/${id}`),
  search: (query: string, topK = 5) => api.post('/knowledge/search', { query, topK })
};

/** Built-in agent tools (keyless web search + status) — orchestrator via gateway. */
export const toolsService = {
  status: () => api.get('/tools/status'),
  webSearch: (query: string, maxResults = 5) =>
    api.post('/tools/web-search', { query, maxResults })
};

// ===== Prompt library =====
export const promptsService = {
  list: () => api.get('/memory/prompts'),
  get: (id: string) => api.get(`/memory/prompts/${id}`),
  create: (data: { name: string; template: string; description?: string; variables?: string[] }) =>
    api.post('/memory/prompts', data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/memory/prompts/${id}`, data),
  remove: (id: string) => api.delete(`/memory/prompts/${id}`),
  render: (id: string, variables: Record<string, string>) =>
    api.post(`/memory/prompts/${id}/render`, { variables })
};

export default api;
