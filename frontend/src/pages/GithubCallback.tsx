import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';
import { Loader2 } from 'lucide-react';
import { GithubIcon } from '@/components/icons/github';

/**
 * Landing page for the backend OAuth redirect: /auth/github/callback?code=...
 * Exchanges the one-time code for tokens, then lands on /chat. Failures are
 * bounced by the backend to /login?github_error=..., so this page only sees
 * the happy path plus client-side exchange errors.
 */
export default function GithubCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { loginWithGithub } = useAuth();
  const t = useT();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // React strict-mode double-invoke guard
    started.current = true;
    const code = searchParams.get('code');
    if (!code) {
      setFailed(true);
      return;
    }
    loginWithGithub(code)
      .then(() => navigate('/chat'))
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center">
              <GithubIcon className="w-8 h-8 text-white" />
            </div>
          </div>
          <CardTitle className="text-2xl">DRS AI</CardTitle>
          <CardDescription>{t('auth.tagline')}</CardDescription>
        </CardHeader>
        <CardContent>
          {failed ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-destructive" role="alert">
                {t('auth.githubSignInFailed')}
              </p>
              <Button asChild variant="outline" className="w-full">
                <Link to="/login">{t('auth.backToSignIn')}</Link>
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 text-muted-foreground py-4">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{t('auth.githubSigningIn')}</span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
