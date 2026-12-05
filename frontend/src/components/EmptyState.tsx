import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

/**
 * Shared empty-state for list pages: icon, title and an optional hint about
 * what to do next. Keeps first-run screens friendly instead of blank.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
}) {
  return (
    <Card>
      <CardContent className="py-12 px-6 text-center">
        <Icon className="w-12 h-12 mx-auto text-muted-foreground opacity-40 mb-4" />
        <h3 className="text-lg font-medium">{title}</h3>
        {description && (
          <p className="text-sm text-muted-foreground mt-2 max-w-sm mx-auto">{description}</p>
        )}
      </CardContent>
    </Card>
  );
}
