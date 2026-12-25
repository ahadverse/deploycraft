'use client';

import { apiFetch } from '@deploycraft/api-client';
import type { ReleaseTrace, ReleaseTraceDeployment } from '@deploycraft/shared';
import { Badge, Card, CardContent, EmptyState, Skeleton } from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense } from 'react';

type Variant = 'default' | 'secondary' | 'destructive' | 'outline';

const deploymentVariant = (status: string): Variant =>
  status === 'SUCCESS' ? 'default' : status === 'FAILED' ? 'destructive' : status === 'BUILDING' ? 'secondary' : 'outline';

const incidentVariant = (status: string): Variant =>
  status === 'RESOLVED' || status === 'CLOSED' ? 'outline' : 'destructive';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '—');

function DeploymentNode({ d }: { d: ReleaseTraceDeployment }) {
  return (
    <li className="relative pl-8">
      {/* The dot on the chain line. */}
      <span
        aria-hidden="true"
        className={`absolute left-[7px] top-5 size-3 rounded-full ring-4 ring-background ${
          d.incidents.length ? 'bg-destructive' : 'bg-primary'
        }`}
      />
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/deployments/${d.id}`} className="font-medium underline-offset-4 hover:underline">
              Deployment #{d.id}
            </Link>
            <Badge variant={deploymentVariant(d.status)}>{d.status}</Badge>
            <Badge variant="outline">{d.environmentName}</Badge>
            <span className="text-xs text-muted-foreground">{d.trigger}</span>
          </div>
          <p className="text-sm">
            <span className="font-mono">{d.commitSha.slice(0, 7)}</span> · {d.branch}
            {d.commitMessage && <span className="text-muted-foreground"> · {d.commitMessage}</span>}
          </p>
          <p className="text-xs text-muted-foreground">
            Created {when(d.createdAt)} · Finished {when(d.finishedAt)}
            {d.url && (
              <>
                {' · '}
                <a className="underline" href={d.url} target="_blank" rel="noreferrer">
                  Open
                </a>
              </>
            )}
          </p>

          {d.incidents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No incidents caused by this deployment.</p>
          ) : (
            <ul className="space-y-2 border-l-2 border-destructive/40 pl-4">
              {d.incidents.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant="secondary">{i.severity}</Badge>
                  <Link href={`/incidents/${i.id}`} className="font-medium underline-offset-4 hover:underline">
                    {i.title}
                  </Link>
                  <Badge variant={incidentVariant(i.status)}>{i.status}</Badge>
                  <span className="text-xs text-muted-foreground">
                    Started {when(i.startedAt)}
                    {i.resolvedAt && ` · Resolved ${when(i.resolvedAt)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </li>
  );
}

function TraceContent() {
  const id = Number(useParams<{ id: string }>().id);
  const trace = useQuery({
    queryKey: ['releases', 'trace', id],
    queryFn: () => apiFetch<ReleaseTrace>(`/releases/${id}/trace`),
    enabled: Number.isInteger(id) && id > 0,
  });

  if (trace.isPending) return <Skeleton className="h-64 w-full" />;
  if (trace.isError) {
    return <EmptyState title="Could not load the trace" description={trace.error.message} />;
  }

  const r = trace.data;
  const incidents = r.deployments.reduce((n, d) => n + d.incidents.length, 0);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <Link href={`/releases/${r.id}`} className="text-sm text-muted-foreground">
        ← Release {r.version}
      </Link>

      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">
            Trace: <span className="font-mono">{r.version}</span>
          </h1>
          <Badge>{r.status}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {r.projectName}
          {r.title && ` · ${r.title}`} · Published {when(r.publishedAt)} · {r.deployments.length}{' '}
          {r.deployments.length === 1 ? 'deployment' : 'deployments'}, {incidents}{' '}
          {incidents === 1 ? 'incident' : 'incidents'}
        </p>
      </div>

      {r.deployments.length === 0 ? (
        <EmptyState
          title="No deployments in this release"
          description="Link deployments on the release page to trace them here."
        />
      ) : (
        <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[12px] before:top-2 before:w-px before:bg-border">
          {r.deployments.map((d) => (
            <DeploymentNode key={d.id} d={d} />
          ))}
        </ol>
      )}
    </div>
  );
}

/** T61: release → its deployments → the incidents each one caused. */
export function ReleaseTracePage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <TraceContent />
    </Suspense>
  );
}
