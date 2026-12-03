import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { useT } from '@/i18n';

interface Props {
  children: ReactNode;
  t: (key: string) => string;
}
interface State {
  hasError: boolean;
  message: string;
}

/**
 * Last-resort crash screen. Without it, any render error (e.g. a lazy route
 * chunk that fails to load) unmounts the whole root and leaves a black page.
 */
class ErrorBoundaryInner extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || '' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const { t } = this.props;
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
          <div className="text-center max-w-md space-y-4">
            <AlertTriangle className="w-12 h-12 mx-auto text-destructive" />
            <h1 className="text-xl font-semibold">{t('errors.title')}</h1>
            <p className="text-muted-foreground">{t('errors.desc')}</p>
            {this.state.message && (
              <p className="text-xs text-muted-foreground break-all" dir="ltr">
                {this.state.message}
              </p>
            )}
            <Button onClick={() => window.location.reload()}>
              <RefreshCw className="w-4 h-4 me-2" />
              {t('errors.reload')}
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function ErrorBoundary({ children }: { children: ReactNode }) {
  const t = useT();
  return <ErrorBoundaryInner t={t}>{children}</ErrorBoundaryInner>;
}
