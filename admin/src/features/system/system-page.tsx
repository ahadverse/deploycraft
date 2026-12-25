import type { AdminSystemHealth } from '@deploycraft/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import { getSystemHealth } from './api';

const QUEUE_LABELS: Record<string, string> = {
  builds: 'Build queue',
  'github-events': 'GitHub events queue',
};

function ServiceCard({
  title,
  state,
}: {
  title: string;
  state: AdminSystemHealth['database'];
}) {
  return (
    <Card className={state.up ? 'border-l-4 border-l-emerald-500' : 'border-l-4 border-l-destructive'}>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{title}</CardTitle>
        <Badge variant={state.up ? 'default' : 'destructive'}>{state.up ? 'Up' : 'Down'}</Badge>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {state.up ? `Answered in ${state.latencyMs} ms` : (state.error ?? 'Not reachable')}
      </CardContent>
    </Card>
  );
}

/** T67: live state of the database, Redis and each job queue. Refreshes every 15 seconds. */
export function AdminSystemPage() {
  const health = useQuery({
    queryKey: ['admin', 'system'],
    queryFn: getSystemHealth,
    refetchInterval: 15_000,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">System</h1>
          {health.data && (
            <p className="text-sm text-muted-foreground">
              Checked {new Date(health.data.checkedAt).toLocaleTimeString()}
            </p>
          )}
        </div>
        <Button variant="outline" disabled={health.isFetching} onClick={() => void health.refetch()}>
          {health.isFetching ? 'Checking…' : 'Refresh'}
        </Button>
      </div>

      {health.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : health.isError ? (
        <EmptyState title="Could not check the system" description={health.error.message} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <ServiceCard title="Database" state={health.data.database} />
            <ServiceCard title="Redis" state={health.data.redis} />
          </div>
          {health.data.queues.length === 0 ? (
            <EmptyState title="Queue counts unavailable" description="Redis must be up to read the queues." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {health.data.queues.map((q) => (
                <Card key={q.name} className={q.failed > 0 ? 'border-l-4 border-l-destructive' : 'border-l-4 border-l-emerald-500'}>
                  <CardHeader>
                    <CardTitle className="text-base">{QUEUE_LABELS[q.name] ?? q.name}</CardTitle>
                    <CardDescription>Jobs kept for 7 days</CardDescription>
                  </CardHeader>
                  <CardContent className="grid grid-cols-4 gap-2 text-center">
                    {(
                      [
                        ['Waiting', q.waiting],
                        ['Active', q.active],
                        ['Delayed', q.delayed],
                        ['Failed', q.failed],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label}>
                        <p
                          className={`text-2xl font-semibold ${label === 'Failed' && value > 0 ? 'text-destructive' : ''}`}
                        >
                          {value}
                        </p>
                        <p className="text-xs text-muted-foreground">{label}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
