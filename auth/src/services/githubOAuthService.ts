import crypto from 'crypto';
import { Op } from 'sequelize';
import { v4 as uuidv4 } from 'uuid';
import redis from '../utils/redis';
import logger from '../utils/logger';
import { encryptSecret, isEncryptionConfigured } from '../utils/crypto';
import { User, GithubAccount } from '../models';
import authService from './authService';
import type { AuthTokens } from '../types';

const STATE_TTL = 600; // seconds
const CODE_TTL = 120;
const SCOPES = 'read:user user:email repo';

const oauthBase = () => (process.env.GITHUB_OAUTH_URL || 'https://github.com').replace(/\/$/, '');
const apiBase = () => (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');

export class GithubAuthError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

interface GithubProfile {
  id: number;
  login: string;
  avatar_url?: string;
  email?: string | null;
}

class GithubOAuthService {
  isConfigured(): boolean {
    return Boolean(
      process.env.GITHUB_CLIENT_ID &&
      process.env.GITHUB_CLIENT_SECRET &&
      process.env.GITHUB_CALLBACK_URL &&
      isEncryptionConfigured()
    );
  }

  frontendUrl(): string {
    return (process.env.FRONTEND_URL || 'http://localhost:80').replace(/\/$/, '');
  }

  async buildAuthorizeUrl(): Promise<string> {
    const state = crypto.randomBytes(32).toString('hex');
    await redis.set(`gh:state:${state}`, '1', 'EX', STATE_TTL);
    const params = new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID as string,
      redirect_uri: process.env.GITHUB_CALLBACK_URL as string,
      scope: SCOPES,
      state,
      allow_signup: 'true'
    });
    return `${oauthBase()}/login/oauth/authorize?${params.toString()}`;
  }

  private async consumeState(state: string): Promise<boolean> {
    const res = await redis.multi().get(`gh:state:${state}`).del(`gh:state:${state}`).exec();
    return Boolean(res && res[0] && res[0][1]);
  }

  private async ghJson<T>(url: string, init: RequestInit): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: { Accept: 'application/json', 'User-Agent': 'DRS-AI', ...(init.headers || {}) },
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) throw new GithubAuthError('GITHUB_API_ERROR', `GitHub responded ${res.status}`);
    return (await res.json()) as T;
  }

  private cleanUsername(login: string): string {
    const base = login.replace(/[^A-Za-z0-9]/g, '').slice(0, 40) || 'ghuser';
    return base.length >= 3 ? base : base.padEnd(3, '0');
  }

  private async uniqueUsername(login: string): Promise<string> {
    const base = this.cleanUsername(login);
    let candidate = base;
    for (let i = 0; i < 20; i++) {
      if (!(await User.findOne({ where: { username: candidate } }))) return candidate;
      candidate = `${base}${crypto.randomInt(100, 99999)}`.slice(0, 50);
    }
    throw new GithubAuthError('USERNAME_TAKEN', 'Could not allocate a username');
  }

  /** Handle GitHub's redirect. Returns a one-time code the frontend exchanges for DRS tokens. */
  async handleCallback(code: string, state: string): Promise<string> {
    if (!code || !state || !(await this.consumeState(state))) {
      throw new GithubAuthError('INVALID_STATE', 'Sign-in session expired or invalid');
    }

    const tokenRes = await this.ghJson<{ access_token?: string; scope?: string; error?: string }>(
      `${oauthBase()}/login/oauth/access_token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code,
          redirect_uri: process.env.GITHUB_CALLBACK_URL
        })
      }
    );
    if (!tokenRes.access_token) {
      throw new GithubAuthError('TOKEN_EXCHANGE_FAILED', 'GitHub did not issue a token');
    }
    const ghToken = tokenRes.access_token;
    const auth = { Authorization: `Bearer ${ghToken}` };

    const profile = await this.ghJson<GithubProfile>(`${apiBase()}/user`, { headers: auth });
    const emails = await this.ghJson<Array<{ email: string; primary: boolean; verified: boolean }>>(
      `${apiBase()}/user/emails`,
      { headers: auth }
    ).catch(() => []);
    const verified = emails.find((e) => e.primary && e.verified);
    const email = (verified?.email || `${profile.id}+${profile.login}@users.noreply.github.com`).toLowerCase();
    const encryptedToken = encryptSecret(ghToken);
    const githubId = String(profile.id);

    let account = await GithubAccount.findOne({ where: { githubId } });
    let user: User | null = null;

    if (account) {
      user = await User.findByPk(account.userId);
    } else if (verified) {
      // Link by email only when GitHub vouches for it (verified + primary).
      user = await User.findOne({ where: { email } });
      if (user && user.twoFactorEnabled) {
        throw new GithubAuthError('LINK_REQUIRES_PASSWORD', 'Sign in with your password to link GitHub (2FA is enabled)');
      }
    }

    if (!user) {
      user = await User.create({
        id: uuidv4(),
        email,
        username: await this.uniqueUsername(profile.login),
        // Unusable random password: GitHub accounts sign in through OAuth.
        passwordHash: crypto.randomBytes(48).toString('hex'),
        role: 'user',
        isActive: true,
        isEmailVerified: Boolean(verified),
        twoFactorEnabled: false
      });
    }
    if (!user.isActive) throw new GithubAuthError('ACCOUNT_DISABLED', 'Account is disabled');

    const fields = {
      githubId,
      login: profile.login,
      avatarUrl: profile.avatar_url,
      scopes: tokenRes.scope || '',
      encryptedToken
    };
    if (account) await account.update(fields);
    else account = await GithubAccount.create({ id: uuidv4(), userId: user.id, ...fields });

    await user.update({ lastLoginAt: new Date() });
    const oneTime = crypto.randomBytes(32).toString('hex');
    await redis.set(`gh:code:${oneTime}`, user.id, 'EX', CODE_TTL);
    logger.info('GitHub sign-in completed', { userId: user.id, login: profile.login });
    return oneTime;
  }

  /** Swap the one-time code for DRS tokens (single use). */
  async exchange(oneTime: string, ip: string, ua: string): Promise<{ user: User; tokens: AuthTokens }> {
    const res = await redis.multi().get(`gh:code:${oneTime}`).del(`gh:code:${oneTime}`).exec();
    const userId = res && res[0] && (res[0][1] as string | null);
    if (!userId) throw new GithubAuthError('INVALID_CODE', 'Code expired or already used');
    const user = await User.findOne({ where: { id: userId, isActive: true, [Op.and]: [] } });
    if (!user) throw new GithubAuthError('INVALID_CODE', 'Account not found');
    const tokens = await authService.generateTokens(user, ip, ua);
    return { user, tokens };
  }
}

export default new GithubOAuthService();
