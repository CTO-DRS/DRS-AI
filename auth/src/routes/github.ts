import { Router, Request, Response } from 'express';
import githubOAuth, { GithubAuthError } from '../services/githubOAuthService';
import logger from '../utils/logger';

const router = Router();

// Lets the frontend show "Continue with GitHub" only when the server is set up.
router.get('/config', (_req: Request, res: Response) => {
  res.json({ success: true, data: { enabled: githubOAuth.isConfigured() } });
});

router.get('/login', async (_req: Request, res: Response) => {
  if (!githubOAuth.isConfigured()) {
    return res.status(503).json({
      success: false,
      error: { code: 'GITHUB_NOT_CONFIGURED', message: 'GitHub sign-in is not configured on this server' }
    });
  }
  try {
    res.redirect(302, await githubOAuth.buildAuthorizeUrl());
  } catch (error) {
    logger.error('GitHub login start failed:', error);
    res.redirect(302, `${githubOAuth.frontendUrl()}/login?github_error=START_FAILED`);
  }
});

router.get('/callback', async (req: Request, res: Response) => {
  const front = githubOAuth.frontendUrl();
  if (!githubOAuth.isConfigured()) return res.redirect(302, `${front}/login?github_error=GITHUB_NOT_CONFIGURED`);
  if (req.query.error) return res.redirect(302, `${front}/login?github_error=ACCESS_DENIED`);
  try {
    const code = await githubOAuth.handleCallback(String(req.query.code || ''), String(req.query.state || ''));
    res.redirect(302, `${front}/auth/github/callback?code=${encodeURIComponent(code)}`);
  } catch (error) {
    const errCode = error instanceof GithubAuthError ? error.code : 'CALLBACK_FAILED';
    logger.warn('GitHub callback failed', { code: errCode });
    if (!(error instanceof GithubAuthError)) logger.error('GitHub callback error:', error);
    res.redirect(302, `${front}/login?github_error=${encodeURIComponent(errCode)}`);
  }
});

router.post('/exchange', async (req: Request, res: Response) => {
  try {
    const { user, tokens } = await githubOAuth.exchange(
      String(req.body?.code || ''),
      req.ip || 'unknown',
      req.headers['user-agent'] || 'unknown'
    );
    res.json({ success: true, data: { user, tokens } });
  } catch (error) {
    const known = error instanceof GithubAuthError;
    if (!known) logger.error('GitHub exchange error:', error);
    res.status(known ? 401 : 500).json({
      success: false,
      error: { code: known ? (error as GithubAuthError).code : 'INTERNAL_ERROR', message: known ? (error as Error).message : 'Internal error' }
    });
  }
});

export default router;
