import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { chatService } from '@/services/api';
import { Model } from '@/types';
import { toast } from 'sonner';
import { useT } from '@/i18n';
import { EmptyState } from '@/components/EmptyState';
import { Cpu, Download, Trash2, RefreshCw, Loader2 } from 'lucide-react';

interface PullState {
  status: string;
  completed?: number;
  total?: number;
}

export default function Models() {
  const t = useT();
  const [models, setModels] = useState<Model[]>([]);
  const [pulling, setPulling] = useState<Record<string, PullState>>({});
  const [pullName, setPullName] = useState('');
  const [, setIsLoading] = useState(false);

  const loadModels = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await chatService.getModels();
      // Backend envelope: { success, data: { models, pulling } }
      const data = response.data?.data ?? response.data ?? {};
      setModels(data.models ?? []);
      setPulling(data.pulling ?? {});
    } catch {
      toast.error(t('models.loadFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  // Poll while any pull is in progress so progress bars advance.
  const pullingCount = Object.keys(pulling).length;
  useEffect(() => {
    loadModels();
  }, [loadModels]);
  useEffect(() => {
    if (pullingCount === 0) return;
    const timer = setInterval(loadModels, 3000);
    return () => clearInterval(timer);
  }, [pullingCount, loadModels]);

  const pull = async (name: string) => {
    const model = name.trim();
    if (!model) return;
    try {
      setPulling(prev => ({ ...prev, [model]: { status: 'starting' } }));
      await chatService.pullModel(model);
      toast.success(`${t('models.pulled')}: ${model}`);
      setPullName('');
      await loadModels();
    } catch {
      toast.error(`${t('models.pullFailed')} ${model}`);
      await loadModels();
    }
  };

  const remove = async (name: string) => {
    try {
      await chatService.deleteModel(name);
      toast.success(`${t('models.deleted')} ${name}`);
      await loadModels();
    } catch {
      toast.error(`${t('models.deleteFailed')} ${name}`);
    }
  };

  const formatSize = (bytes: number) => {
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(2)} GB`;
  };

  const pullPercent = (p: PullState) =>
    p.completed && p.total ? Math.round((p.completed / p.total) * 100) : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">{t('models.title')}</h1>
        <p className="text-muted-foreground mt-2">
          {t('models.subtitle')}
        </p>
      </div>

      {/* Pull a new model */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={pullName}
              onChange={(e) => setPullName(e.target.value)}
              placeholder={t('models.pullPlaceholder')}
              onKeyDown={(e) => { if (e.key === 'Enter') pull(pullName); }}
            />
            <Button onClick={() => pull(pullName)} disabled={!pullName.trim()} className="shrink-0">
              <Download className="w-4 h-4 me-2" />
              {t('models.pull')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Active downloads */}
      {Object.entries(pulling).map(([name, p]) => (
        <Card key={`pulling-${name}`}>
          <CardContent className="pt-6 space-y-2">
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <p className="text-sm font-medium">{t('models.downloading')} {name}</p>
              <span className="text-xs text-muted-foreground">{p.status}</span>
            </div>
            <Progress value={pullPercent(p)} />
          </CardContent>
        </Card>
      ))}

      {models.length === 0 && pullingCount === 0 && (
        <EmptyState icon={Cpu} title={t('models.emptyTitle')} description={t('models.emptySubtitle')} />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {models.map((model) => (
          <Card key={model.id}>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                    <Cpu className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">{model.name}</CardTitle>
                    <CardDescription>{model.family}</CardDescription>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">{model.description}</p>

              <div className="flex flex-wrap gap-2">
                {model.capabilities.chat && (
                  <Badge variant="secondary">{t('models.capChat')}</Badge>
                )}
                {model.capabilities.code && (
                  <Badge variant="secondary">{t('models.capCode')}</Badge>
                )}
                {model.capabilities.reasoning && (
                  <Badge variant="secondary">{t('models.capReasoning')}</Badge>
                )}
                {model.capabilities.vision && (
                  <Badge variant="secondary">{t('models.capVision')}</Badge>
                )}
                {model.capabilities.embedding && (
                  <Badge variant="secondary">{t('models.capEmbedding')}</Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">{t('models.size')}</p>
                  <p className="font-medium">{formatSize(model.size)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('models.parameters')}</p>
                  <p className="font-medium">{model.parameters}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('models.quantization')}</p>
                  <p className="font-medium">{model.quantization}</p>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1" onClick={() => pull(model.id)}>
                  <RefreshCw className="w-4 h-4 me-2" />
                  {t('models.update')}
                </Button>
                <Button variant="outline" size="sm" className="text-destructive" onClick={() => remove(model.id)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
