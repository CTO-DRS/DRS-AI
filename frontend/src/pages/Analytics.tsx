import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Users, MessageSquare, Cpu, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { adminService } from '@/services/api';
import { SystemStats } from '@/types';
import { toast } from 'sonner';
import { useT } from '@/i18n';

export default function Analytics() {
  const t = useT();
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadStats = useCallback(async () => {
    try {
      const response = await adminService.getStats();
      // Backend envelope: { success, data: stats }
      setStats(response.data?.data ?? response.data);
    } catch {
      toast.error(t('analytics.loadFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const statCards = [
    {
      title: t('analytics.totalUsers'),
      value: stats?.users.total || 0,
      change: `+${stats?.users.activeToday || 0} ${t('analytics.activeToday')}`,
      icon: Users,
      color: 'from-blue-500 to-cyan-500'
    },
    {
      title: t('analytics.conversations'),
      value: stats?.conversations || 0,
      change: t('analytics.totalChats'),
      icon: MessageSquare,
      color: 'from-green-500 to-emerald-500'
    },
    {
      title: t('analytics.messages'),
      value: stats?.messages || 0,
      change: t('analytics.totalMessages'),
      icon: BarChart3,
      color: 'from-purple-500 to-pink-500'
    },
    {
      title: t('analytics.memories'),
      value: stats?.memories || 0,
      change: t('analytics.storedMemories'),
      icon: Cpu,
      color: 'from-orange-500 to-red-500'
    }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t('analytics.title')}</h1>
        <p className="text-muted-foreground mt-2">
          {t('analytics.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((card) => (
          <Card key={card.title}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{card.title}</p>
                  <p className="text-3xl font-bold mt-1">
                    {isLoading ? '-' : card.value.toLocaleString()}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {card.change}
                  </p>
                </div>
                <div className={`w-12 h-12 bg-gradient-to-br ${card.color} rounded-lg flex items-center justify-center`}>
                  <card.icon className="w-6 h-6 text-white" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t('analytics.usageTrends')}</CardTitle>
          </CardHeader>
          <CardContent className="h-64 flex items-center justify-center">
            <div className="text-center text-muted-foreground">
              <TrendingUp className="w-12 h-12 mx-auto mb-4" />
              <p>{t('analytics.usageComingSoon')}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('analytics.modelPerformance')}</CardTitle>
          </CardHeader>
          <CardContent className="h-64 flex items-center justify-center">
            <div className="text-center text-muted-foreground">
              <Cpu className="w-12 h-12 mx-auto mb-4" />
              <p>{t('analytics.modelComingSoon')}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
