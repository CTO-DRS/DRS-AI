import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { authService, getApiUrl } from '@/services/api';
import { useT } from '@/i18n';
import { Sparkles, Loader2, Eye, EyeOff } from 'lucide-react';
import { GithubIcon } from '@/components/icons/github';
import { GoogleIcon } from '@/components/icons/google';
import { signInWithFirebaseGoogle } from '@/services/firebaseAuth';

export default function Login() {
  const navigate = useNavigate();
  const { login, loginWithFirebase, isAuthenticated } = useAuth();
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [requires2FA, setRequires2FA] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [githubEnabled, setGithubEnabled] = useState(false);
  const [firebaseEnabled, setFirebaseEnabled] = useState(false);
  const [searchParams] = useSearchParams();

  useEffect(() => {
    // The backend bounces OAuth failures back to /login?github_error=CODE.
    const githubError = searchParams.get('github_error');
    if (githubError) {
      setError(t(githubError === 'ACCESS_DENIED' ? 'auth.githubAccessDenied' : 'auth.githubSignInFailed'));
    }
    authService.githubConfig()
      .then((r) => setGithubEnabled(!!r.data?.data?.enabled))
      .catch(() => setGithubEnabled(false));
    authService.firebaseConfig()
      .then((r) => setFirebaseEnabled(!!r.data?.data?.enabled))
      .catch(() => setFirebaseEnabled(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGithubLogin = () => {
    // Full-page redirect: the gateway starts the OAuth dance with GitHub.
    window.location.href = `${getApiUrl()}/auth/github/login`;
  };

  const handleGoogleLogin = async () => {
    setError('');
    setIsLoading(true);
    try {
      // Popup sign-in with Firebase; the ID token goes to the server, which
      // verifies it with firebase-admin and issues DRS tokens.
      const idToken = await signInWithFirebaseGoogle();
      await loginWithFirebase(idToken);
      navigate('/chat');
    } catch {
      setError(t('auth.firebaseSignInFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  if (isAuthenticated) {
    navigate('/');
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      await login(email, password, requires2FA ? twoFactorCode : undefined);
      navigate('/chat');
    } catch (error) {
      const respMessage = (
        error as { response?: { data?: { error?: { message?: string } } } }
      )?.response?.data?.error?.message;
      if (typeof respMessage === 'string' && respMessage.includes('Two-factor')) {
        setRequires2FA(true);
        setError('');
      } else {
        setError(respMessage || t('auth.loginFailed'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center">
              <Sparkles className="w-8 h-8 text-white" />
            </div>
          </div>
          <CardTitle className="text-2xl">DRS AI</CardTitle>
          <CardDescription>{t('auth.tagline')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t('auth.email')}</Label>
              <Input
                id="email"
                type="email"
                placeholder={t('auth.emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{t('auth.password')}</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={t('auth.passwordPlaceholder')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="pe-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {requires2FA && (
              <div className="space-y-2">
                <Label htmlFor="2fa">{t('auth.twoFactorCode')}</Label>
                <Input
                  id="2fa"
                  type="text"
                  placeholder={t('auth.twoFactorCodePlaceholder')}
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </div>
            )}

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 me-2 animate-spin" />
                  {t('auth.signingIn')}
                </>
              ) : (
                t('auth.signIn')
              )}
            </Button>

            {(githubEnabled || firebaseEnabled) && (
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
                  <Button type="button" variant="outline" className="w-full" onClick={handleGithubLogin}>
                    <GithubIcon className="w-4 h-4 me-2" />
                    {t('auth.continueWithGithub')}
                  </Button>
                )}
                {firebaseEnabled && (
                  <Button type="button" variant="outline" className="w-full" onClick={handleGoogleLogin} disabled={isLoading}>
                    <GoogleIcon className="w-4 h-4 me-2" />
                    {t('auth.continueWithGoogle')}
                  </Button>
                )}
              </>
            )}

            <p className="text-sm text-center text-muted-foreground">
              {t('auth.noAccount')}{' '}
              <Link to="/register" className="text-primary underline underline-offset-4">
                {t('auth.register')}
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
