import redis from '../utils/redis';
import logger from '../utils/logger';
import { decryptSecret } from '../utils/crypto';
import { GithubAccount } from '../models';

// Read-only GitHub workspace operations on behalf of a signed-in user.
// The user's GitHub token is decrypted in memory per call and never logged
// or returned. Listings are cached briefly in Redis to stay under rate limits.

const apiBase = () => (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');
const CACHE_TTL = 60; // seconds

export class GithubWorkspaceError extends Error {
  constructor(public code: string, message: string, public status = 400) {
    super(message);
  }
}

export interface RepoSummary {
  id: number;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  description: string | null;
  updatedAt: string;
  language: string | null;
}

export interface BranchSummary {
  name: string;
  sha: string;
  protected: boolean;
}

export interface ContentEntry {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size: number;
  sha: string;
}

export interface FileContent extends ContentEntry {
  type: 'file';
  content: string; // decoded UTF-8
  truncated: boolean;
}

class GithubWorkspaceService {
  private async tokenFor(userId: string): Promise<string> {
    const account = await GithubAccount.findOne({ where: { userId } });
    if (!account) throw new GithubWorkspaceError('GITHUB_NOT_LINKED', 'No GitHub account linked', 404);
    return decryptSecret(account.encryptedToken);
  }

  private async ghJson<T>(token: string, path: string): Promise<T> {
    const res = await fetch(`${apiBase()}${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'DRS-AI',
        Authorization: `Bearer ${token}`
      },
      signal: AbortSignal.timeout(15000)
    });
    if (res.status === 404) throw new GithubWorkspaceError('NOT_FOUND', 'Not found on GitHub (no access?)', 404);
    if (res.status === 403 || res.status === 429) {
      throw new GithubWorkspaceError('RATE_LIMITED', 'GitHub rate limit reached, try again shortly', 429);
    }
    if (!res.ok) throw new GithubWorkspaceError('GITHUB_API_ERROR', `GitHub responded ${res.status}`, 502);
    return (await res.json()) as T;
  }

  private async cached<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
    try {
      const hit = await redis.get(key);
      if (hit) return JSON.parse(hit) as T;
    } catch {
      // cache miss path continues below
    }
    const value = await fetcher();
    try {
      await redis.set(key, JSON.stringify(value), 'EX', CACHE_TTL);
    } catch {
      // caching is best-effort
    }
    return value;
  }

  async listRepos(userId: string): Promise<RepoSummary[]> {
    const token = await this.tokenFor(userId);
    return this.cached(`gh:repos:${userId}`, async () => {
      const repos = await this.ghJson<Array<Record<string, unknown>>>(
        token,
        '/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator'
      );
      return repos.map((r) => ({
        id: r.id as number,
        name: r.name as string,
        fullName: r.full_name as string,
        private: Boolean(r.private),
        defaultBranch: (r.default_branch as string) || 'main',
        description: (r.description as string) || null,
        updatedAt: r.updated_at as string,
        language: (r.language as string) || null
      }));
    });
  }

  async listBranches(userId: string, owner: string, repo: string): Promise<BranchSummary[]> {
    const token = await this.tokenFor(userId);
    return this.cached(`gh:branches:${userId}:${owner}/${repo}`, async () => {
      const branches = await this.ghJson<Array<Record<string, unknown>>>(
        token,
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`
      );
      return branches.map((b) => ({
        name: b.name as string,
        sha: ((b.commit as Record<string, unknown>)?.sha as string) || '',
        protected: Boolean(b.protected)
      }));
    });
  }

  async listPath(userId: string, owner: string, repo: string, path: string, ref?: string): Promise<ContentEntry[]> {
    const token = await this.tokenFor(userId);
    const q = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const entries = await this.ghJson<Array<Record<string, unknown>>>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}${q}`
    );
    if (!Array.isArray(entries)) throw new GithubWorkspaceError('NOT_A_DIRECTORY', 'Path is not a directory', 400);
    return entries
      .map((e) => ({
        name: e.name as string,
        path: e.path as string,
        type: (e.type === 'dir' ? 'dir' : 'file') as 'file' | 'dir',
        size: (e.size as number) || 0,
        sha: (e.sha as string) || ''
      }))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
  }

  async readFile(userId: string, owner: string, repo: string, path: string, ref?: string): Promise<FileContent> {
    const token = await this.tokenFor(userId);
    const q = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const entry = await this.ghJson<Record<string, unknown>>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}${q}`
    );
    if (entry.type !== 'file') throw new GithubWorkspaceError('NOT_A_FILE', 'Path is not a file', 400);
    const raw = Buffer.from(String(entry.content || ''), 'base64');
    const truncated = raw.length > 256 * 1024;
    const content = raw.subarray(0, 256 * 1024).toString('utf8');
    return {
      name: entry.name as string,
      path: entry.path as string,
      type: 'file',
      size: (entry.size as number) || 0,
      sha: (entry.sha as string) || '',
      content,
      truncated
    };
  }
}

export default new GithubWorkspaceService();
