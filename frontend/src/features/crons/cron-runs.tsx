'use client';

import { useQuery } from '@tanstack/react-query';
import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@deploycraft/ui';
import { StatusBadge } from '@/components/status-badge';
import { dateTime } from '@/lib/format';
import { listCronRuns, type CronJobItem } from './api';

type CronRunsProps = {
  cron: CronJobItem;
  onClose: () => void;
};

export function CronRuns({ cron, onClose }: CronRunsProps) {
  const query = useQuery({
    queryKey: ['cron-runs', cron.id],
    queryFn: () => listCronRuns(cron.id),
  });
  const runs = query.data?.data ?? [];

  return (
    <Card>
      <CardHeader className="flex items-center justify-between gap-3">
        <CardTitle>
          Run history · <span className="font-mono">{cron.schedule}</span>
        </CardTitle>
        <Button size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {query.isLoading ? <Skeleton className="h-32 w-full" /> : null}
        {query.isError ? (
          <p className="text-sm text-destructive">Could not load run history.</p>
        ) : null}
        {!query.isLoading && runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">This cron job has not run yet.</p>
        ) : null}
        {runs.map((run) => (
          <div key={run.id} className="space-y-1 rounded-lg border bg-muted/40 p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusBadge status={run.status} />
              <span>Started {dateTime(run.startedAt)}</span>
              {run.finishedAt ? <span>Finished {dateTime(run.finishedAt)}</span> : null}
            </div>
            {run.output ? <pre className="overflow-auto text-xs">{run.output}</pre> : null}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
