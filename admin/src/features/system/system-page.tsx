import type { AdminSystemHealth } from '@deploycraft/shared';
import { Button, cn, Skeleton } from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import { Icon, type IconName } from '@/components/icons';
import { Spinner } from '@/components/loading';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { getSystemHealth } from './api';

const QUEUE_LABELS: Record<string, string> = {
  builds: 'Build queue',
  'github-events': 'GitHub events queue',
};

function ServiceCard({
  title,
  icon,
  state,
}: {
  title: string;
  icon: IconName;
  state: AdminSystemHealth['database'];
}) {
  return (
    <div className="flex items-center gap-4 rounded-xl border bg-card p-5 shadow-xs">
      <span
        className={cn(
          'grid size-11 shrink-0 place-items-center rounded-xl',
          state.up ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600',
        )}
      >
        <Icon name={icon} className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="font-medium">{title}</p>
          <StatusBadge tone={state.up ? 'success' : 'danger'}>
            {state.up ? 'Operational' : 'Down'}
          </StatusBadge>
        </div>
        <p className="truncate text-sm text-muted-foreground">
          {state.up ? `Answered in ${state.latencyMs} ms` : (state.error ?? 'Not reachable')}
        </p>
      </div>
    </div>
  );
}

function QueueCard({ queue }: { queue: AdminSystemHealth['queues'][number] }) {
  const stats = [
    ['Waiting', queue.waiting],
    ['Active', queue.active],
    ['Delayed', queue.delayed],
    ['Failed', queue.failed],
  ] as const;
  return (
    <div className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name="server" className="size-4 text-muted-foreground" />
          <p className="font-medium">{QUEUE_LABELS[queue.name] ?? queue.name}</p>
        </div>
        <StatusBadge tone={queue.failed > 0 ? 'warning' : 'success'}>
          {queue.failed > 0 ? `${queue.failed} failed` : 'Healthy'}
        </StatusBadge>
      </div>
      <div className="grid grid-cols-4 divide-x rounded-lg border bg-muted/30">
        {stats.map(([name, value]) => (
          <div key={name} className="px-2 py-3 text-center">
            <p
              className={cn(
                'text-2xl font-semibold tabular-nums',
                name === 'Failed' && value > 0 && 'text-destructive',
              )}
            >
              {value.toLocaleString()}
            </p>
            <p className="text-xs text-muted-foreground">{name}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Finished and failed jobs are kept for 7 days.
      </p>
    </div>
  );
}

function SystemSkeleton() {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex items-center gap-4 rounded-xl border bg-card p-5 shadow-xs">
            <Skeleton className="size-11 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-16 w-full" />
          </div>
        ))}
      </div>
    </>
  );
}

/** T67: live state of the database, Redis and each job queue. Refreshes every 15 seconds. */
export function AdminSystemPage() {
  const health = useQuery({
    queryKey: ['admin', 'system'],
    queryFn: getSystemHealth,
    refetchInterval: 15_000,
    meta: { inlineError: true },
  });
  const allUp = health.data && health.data.database.up && health.data.redis.up;

  return (
    <>
      <PageHeader
        icon="activity"
        title="System health"
        description="Database, Redis and job queues, checked every 15 seconds."
        actions={
          <Button
            variant="outline"
            disabled={health.isFetching}
            onClick={() => void health.refetch()}
          >
            {health.isFetching ? <Spinner /> : <Icon name="refresh" />} Refresh
          </Button>
        }
      />

      {health.isPending ? (
        <SystemSkeleton />
      ) : health.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-5 text-sm text-red-700">
          Could not check the system: {health.error.message}
        </div>
      ) : (
        <>
          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-5 py-3 text-sm',
              allUp
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800',
            )}
          >
            <span className="font-medium">
              {allUp ? 'All systems operational' : 'Some services are down'}
            </span>
            <span className="tabular-nums opacity-80">
              Checked {new Date(health.data.checkedAt).toLocaleTimeString()}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ServiceCard title="Database" icon="database" state={health.data.database} />
            <ServiceCard title="Redis" icon="server" state={health.data.redis} />
          </div>
          {health.data.queues.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              Queue counts are unavailable: Redis must be up to read them.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {health.data.queues.map((q) => (
                <QueueCard key={q.name} queue={q} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
