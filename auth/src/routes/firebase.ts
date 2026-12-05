import { Router, Request, Response } from 'express';
import firebaseAuth, { FirebaseAuthError } from '../services/firebaseAuthService';
import logger from '../utils/logger';

const router = Router();

// Lets the frontend show "Continue with Google" (Firebase) and initialize the
// client SDK. apiKey/authDomain/projectId/appId are public client config.
router.get('/config', (_req: Request, res: Response) => {
  res.json({ success: true, data: firebaseAuth.clientConfig() });
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const { user, tokens } = await firebaseAuth.signInWithIdToken(
      String(req.body?.idToken || ''),
      req.ip || 'unknown',
      req.headers['user-agent'] || 'unknown'
    );
    res.json({ success: true, data: { user, tokens } });
  } catch (error) {
    const known = error instanceof FirebaseAuthError;
    if (!known) logger.error('Firebase sign-in error:', error);
    const code = known ? (error as FirebaseAuthError).code : 'INTERNAL_ERROR';
    const status = known ? (code === 'FIREBASE_NOT_CONFIGURED' ? 503 : 401) : 500;
    res.status(status).json({
      success: false,
      error: { code, message: known ? (error as Error).message : 'Internal error' }
    });
  }
});

export default router;
