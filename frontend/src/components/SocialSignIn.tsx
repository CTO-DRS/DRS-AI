import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { GithubIcon } from '@/components/icons/github';
import { GoogleIcon } from '@/components/icons/google';
import { authService, getApiUrl } from '@/services/api';
import { signInWithFirebaseGoogle } from '@/services/firebaseAuth';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';
import { DEMO_MODE } from '@/services/demoMode';

// "Continue with GitHub / Google" buttons, shown when the server reports each
// provider configured (in demo mode the local adapter enables both and the
// buttons sign in with the canned demo account instead of real OAuth).
export function SocialSignIn({ onError }: { onError: (message: string) => void }) {
  const navigate = useNavigate();
  const { loginWithGithub, loginWithFirebase } = useAuth();
  const t = useT();
  const [githubEnabled, setGithubEnabled] = useState(false);
  const [firebaseEnabled, setFirebaseEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    authService.githubConfig()
      .then((r) => setGithubEnabled(!!r.data?.data?.enabled))
      .catch(() => setGithubEnabled(false));
    authService.firebaseConfig()
      .then((r) => setFirebaseEnabled(!!r.data?.data?.enabled))
      .catch(() => setFirebaseEnabled(false));
  }, []);

  if (!githubEnabled && !firebaseEnabled) return null;

  const handleGithubLogin = async () => {
    if (DEMO_MODE) {
      setBusy(true);
      try {
        await loginWithGithub('demo');
        navigate('/chat');
      } catch {
        onError(t('auth.githubSignInFailed'));
      } finally {
        setBusy(false);
      }
      return;
    }
    // Full-page redirect: the gateway starts the OAuth dance with GitHub.
    window.location.href = `${getApiUrl()}/auth/github/login`;
  };

  const handleGoogleLogin = async () => {
    setBusy(true);
    onError('');
    try {
      // Demo mode skips the popup: the local adapter answers with a demo token.
      const idToken = DEMO_MODE ? 'demo' : await signInWithFirebaseGoogle();
      await loginWithFirebase(idToken);
      navigate('/chat');
    } catch {
      onError(t('auth.firebaseSignInFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-2 text-muted-foreground">
            {t('auth.orContinueWith')}
          </span>
        </div>
      </div>

      {githubEnabled && (
        <Button type="button" variant="outline" className="w-full" onClick={handleGithubLogin} disabled={busy}>
          <GithubIcon className="w-4 h-4 me-2" />
          {t('auth.continueWithGithub')}
        </Button>
      )}
      {firebaseEnabled && (
        <Button type="button" variant="outline" className="w-full" onClick={handleGoogleLogin} disabled={busy}>
          <GoogleIcon className="w-4 h-4 me-2" />
          {t('auth.continueWithGoogle')}
        </Button>
      )}
    </>
  );
}
