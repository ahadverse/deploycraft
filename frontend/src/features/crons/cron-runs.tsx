'use client';

import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Skeleton } from '@deploycraft/ui';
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
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Run history · {cron.schedule}</h2>
        <Button onClick={onClose}>Close</Button>
      </div>
      {query.isLoading ? <Skeleton className="h-32 w-full" /> : null}
      {query.isError ? (
        <p className="text-sm text-destructive">Could not load run history.</p>
      ) : null}
      {!query.isLoading && runs.length === 0 ? (
        <p className="text-sm text-muted-foreground">This cron job has not run yet.</p>
      ) : null}
      {runs.map((run) => (
        <div key={run.id} className="space-y-1 rounded-md bg-muted p-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge>{run.status}</Badge>
            <span>Started {new Date(run.startedAt).toLocaleString()}</span>
            {run.finishedAt ? (
              <span>Finished {new Date(run.finishedAt).toLocaleString()}</span>
            ) : null}
          </div>
          {run.output ? <pre className="overflow-auto text-xs">{run.output}</pre> : null}
        </div>
      ))}
    </div>
  );
}