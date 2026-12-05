import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { initializeApp, cert, App, applicationDefault } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import logger from '../utils/logger';
import { User, FirebaseAccount } from '../models';
import authService from './authService';
import type { AuthTokens } from '../types';

// Firebase Authentication sign-in (Google via Firebase, etc).
// The SPA signs in with the Firebase JS SDK, then posts the Firebase ID token
// here. We verify it server side with firebase-admin and issue DRS tokens.
// Service-account credentials come from env only - never from the repo.

export class FirebaseAuthError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

class FirebaseAuthService {
  private app: App | null = null;

  isConfigured(): boolean {
    // verifyIdToken only needs the project ID: signature verification uses
    // Google's public certs, no service account required. A service account
    // (JSON or email+key) is only needed for privileged admin calls.
    return Boolean(process.env.FIREBASE_PROJECT_ID);
  }

  clientConfig(): { enabled: boolean; apiKey?: string; authDomain?: string; projectId?: string; appId?: string } {
    const enabled = this.isConfigured();
    if (!enabled) return { enabled };
    return {
      enabled,
      apiKey: process.env.FIREBASE_WEB_API_KEY,
      authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${process.env.FIREBASE_PROJECT_ID}.firebaseapp.com`,
      projectId: process.env.FIREBASE_PROJECT_ID,
      appId: process.env.FIREBASE_WEB_APP_ID
    };
  }

  private getApp(): App {
    if (this.app) return this.app;
    if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      this.app = initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
      return this.app;
    }
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      const json = JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_JSON, 'base64').toString('utf8'));
      this.app = initializeApp({ credential: cert(json) });
    } else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      this.app = initializeApp({
        credential: cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n')
        })
      });
    } else {
      // No service account: public-cert ID token verification only.
      this.app = initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
    }
    return this.app;
  }

  private cleanUsername(email: string, name?: string): string {
    const src = (name || email.split('@')[0]).replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
    return src.length >= 3 ? src : `${src || 'fbuser'}`.padEnd(3, '0');
  }

  private async uniqueUsername(email: string, name?: string): Promise<string> {
    const base = this.cleanUsername(email, name);
    let candidate = base;
    for (let i = 0; i < 20; i++) {
      if (!(await User.findOne({ where: { username: candidate } }))) return candidate;
      candidate = `${base}${crypto.randomInt(100, 99999)}`.slice(0, 50);
    }
    throw new FirebaseAuthError('USERNAME_TAKEN', 'Could not allocate a username');
  }

  async signInWithIdToken(idToken: string, ipAddress: string, userAgent: string): Promise<{ user: User; tokens: AuthTokens }> {
    if (!this.isConfigured()) throw new FirebaseAuthError('FIREBASE_NOT_CONFIGURED', 'Firebase sign-in is not configured');
    if (!idToken || idToken.length > 8192) throw new FirebaseAuthError('BAD_TOKEN', 'Invalid ID token');

    let decoded: DecodedIdToken;
    try {
      decoded = await getAuth(this.getApp()).verifyIdToken(idToken);
    } catch (error) {
      logger.warn('Firebase ID token verification failed', { error: (error as Error).message });
      throw new FirebaseAuthError('INVALID_TOKEN', 'Firebase sign-in failed, try again');
    }

    const email = (decoded.email || '').toLowerCase();
    const provider = (decoded.firebase as Record<string, unknown>)?.sign_in_provider as string || 'unknown';
    if (!email) throw new FirebaseAuthError('EMAIL_REQUIRED', 'Your Firebase account has no email address');
    if (!decoded.email_verified) {
      throw new FirebaseAuthError('EMAIL_UNVERIFIED', 'Verify your email with the provider first');
    }

    let account = await FirebaseAccount.findOne({ where: { firebaseUid: decoded.uid } });
    let user: User | null = null;
    if (account) {
      user = await User.findByPk(account.userId);
    } else {
      // Link by email only when Firebase vouches for it (verified email).
      user = await User.findOne({ where: { email } });
      if (user && user.twoFactorEnabled) {
        throw new FirebaseAuthError('LINK_REQUIRES_PASSWORD', 'Sign in with your password to link Firebase (2FA is enabled)');
      }
    }

    if (!user) {
      user = await User.create({
        id: uuidv4(),
        email,
        username: await this.uniqueUsername(email, decoded.name),
        // Unusable random password: Firebase accounts sign in through OAuth.
        passwordHash: crypto.randomBytes(48).toString('hex'),
        role: 'user',
        isActive: true,
        isEmailVerified: true,
        twoFactorEnabled: false
      });
    }
    if (!user.isActive) throw new FirebaseAuthError('ACCOUNT_DISABLED', 'Account is disabled');

    const fields = {
      firebaseUid: decoded.uid,
      email,
      displayName: decoded.name || null,
      photoUrl: decoded.picture || null,
      provider
    };
    if (account) await account.update(fields);
    else await FirebaseAccount.create({ id: uuidv4(), userId: user.id, ...fields });

    await user.update({ lastLoginAt: new Date() });
    const tokens = await authService.generateTokens(user, ipAddress, userAgent);
    return { user, tokens };
  }
}

export default new FirebaseAuthService();
