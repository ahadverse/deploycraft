'use client';

import { Badge, Button, Skeleton } from '@deploycraft/ui';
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
    return <p className="text-sm text-muted-foreground">No cron jobs for this environment yet.</p>;
  }

  return (
    <div className="space-y-2">
      {crons.map((cron) => (
        <div
          key={cron.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-4"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-medium">{cron.schedule}</span>
              <Badge>{cron.enabled ? 'Enabled' : 'Disabled'}</Badge>
              {cron.lastStatus ? <Badge>{cron.lastStatus}</Badge> : null}
            </div>
            <p className="text-sm break-all text-muted-foreground">{cron.target}</p>
            <p className="text-xs text-muted-foreground">
              {cron.lastRunAt
                ? `Last run ${new Date(cron.lastRunAt).toLocaleString()}`
                : 'Never run'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={cron.enabled}
                onChange={() => onToggle(cron)}
                className="h-4 w-4"
              />
              Enabled
            </label>
            <Button onClick={() => onShowRuns(cron)}>Runs</Button>
            <Button onClick={() => onEdit(cron)}>Edit</Button>
            <Button onClick={() => onDelete(cron)}>Delete</Button>
          </div>
        </div>
      ))}
    </div>
  );
}