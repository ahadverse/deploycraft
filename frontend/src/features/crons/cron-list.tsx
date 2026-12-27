'use client';

import { Button, Card, EmptyState, Skeleton } from '@deploycraft/ui';
import { StatusBadge } from '@/components/status-badge';
import { dateTime } from '@/lib/format';
import type { CronJobItem } from './api';

type CronListProps = {
  crons: CronJobItem[];
  isLoading: boolean;
  onToggle: (cron: CronJobItem) => void;
  onEdit: (cron: CronJobItem) => void;
  onDelete: (cron: CronJobItem) => void;
  onShowRuns: (cron: CronJobItem) => void;
};

export function CronList({
  crons,
  isLoading,
  onToggle,
  onEdit,
  onDelete,
  onShowRuns,
}: CronListProps) {
  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (crons.length === 0) {
    return (
      <EmptyState
        title="No cron jobs"
        description="Nothing runs on a schedule in this environment yet."
      />
    );
  }

  return (
    <Card className="gap-0 divide-y py-0">
      {crons.map((cron) => (
        <div key={cron.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-medium">{cron.schedule}</span>
              <StatusBadge status={cron.enabled ? 'ACTIVE' : 'IDLE'}>
                {cron.enabled ? 'Enabled' : 'Disabled'}
              </StatusBadge>
              {cron.lastStatus ? <StatusBadge status={cron.lastStatus} /> : null}
            </div>
            <p className="text-sm break-all text-muted-foreground">{cron.target}</p>
            <p className="text-xs text-muted-foreground">
              {cron.lastRunAt ? `Last run ${dateTime(cron.lastRunAt)}` : 'Never run'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={cron.enabled}
                onChange={() => onToggle(cron)}
                className="size-4 accent-primary"
              />
              Enabled
            </label>
            <Button size="sm" variant="outline" onClick={() => onShowRuns(cron)}>
              Runs
            </Button>
            <Button size="sm" variant="outline" onClick={() => onEdit(cron)}>
              Edit
            </Button>
            <Button size="sm" variant="destructive" onClick={() => onDelete(cron)}>
              Delete
            </Button>
          </div>
        </div>
      ))}
    </Card>
  );
}
