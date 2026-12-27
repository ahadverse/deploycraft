'use client';

import { subscribeToEvents } from '@deploycraft/api-client';
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, Skeleton } from '@deploycraft/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { getDeployment } from './api';
import { BuildLog, type LogLine } from './build-log';
import { DeploymentActions } from './deployment-actions';
import { DeploymentStepper } from './deployment-stepper';
import { RuntimeLogs } from './runtime-logs';
import { duration, RUNNING_STATUSES, statusVariant } from './format';

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/** T30: the saved log, then live lines, steps and status until the deployment finishes. */
function useDeploymentStream(id: number) {
  const queryClient = useQueryClient();
  // Kept with the id they belong to, so another deployment starts with an empty log.
  const [log, setLog] = useState<{ id: number; lines: LogLine[] }>({ id, lines: [] });
  const buffer = useRef<LogLine[]>([]);

  useEffect(() => {
    buffer.current = [];
    let frame = 0;
    const flush = () => {
      frame = 0;
      const incoming = buffer.current;
      buffer.current = [];
      setLog((prev) => {
        const lines = prev.id === id ? prev.lines : [];
        const last = lines.at(-1)?.seq ?? 0;
        const fresh = incoming.filter((l) => l.seq > last);
        if (prev.id === id && fresh.length === 0) return prev;
        return { id, lines: [...lines, ...fresh] };
      });
    };
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ['deployment', id] });
    const close = subscribeToEvents(`/deployments/${id}/logs/stream`, {
      log: (data) => {
        const { seq, line } = data as LogLine;
        buffer.current.push({ seq, line });
        frame ||= requestAnimationFrame(flush);
      },
      step: refresh,
      status: refresh,
      done: () => {
        close();
        refresh();
      },
    });
    return () => {
      close();
      cancelAnimationFrame(frame);
    };
  }, [id, queryClient]);

  return log.id === id ? log.lines : [];
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase text-muted-foreground">{label}</p>
      <div className="font-medium break-words">{children}</div>
    </div>
  );
}

/** T29: one deployment with its steps, live build log and actions. */
export function DeploymentDetail({ id }: { id: number }) {
  const valid = Number.isInteger(id) && id > 0;
  const deployment = useQuery({
    queryKey: ['deployment', id],
    queryFn: () => getDeployment(id),
    enabled: valid,
  });
  const running = RUNNING_STATUSES.includes(deployment.data?.status ?? '');
  const now = useNow(running);
  const lines = useDeploymentStream(id);
  const [logTab, setLogTab] = useState<'build' | 'runtime'>('build');

  if (!valid) return <EmptyState title="Deployment not found" description="The link is not valid." />;
  if (deployment.isPending) return <Skeleton className="h-96 w-full" />;
  if (deployment.isError) {
    return <EmptyState title="Could not load the deployment" description={deployment.error.message} />;
  }

  const d = deployment.data;
  const live = d.environment.currentDeploymentId === d.id;

  return (
    <div className="space-y-6">
      <Link href="/deployments" className="text-sm text-muted-foreground">
        ← Deployments
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 text-2xl font-semibold break-words">{d.commitMessage ?? 'No commit message'}</h1>
            <Badge variant={statusVariant(d.status)}>{d.status}</Badge>
            {live && <Badge variant="outline">Live</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            {d.projectName} · {d.environment.name} · #{d.id}
          </p>
        </div>
        <DeploymentActions deployment={d} />
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Commit">
            <span className="font-mono">{d.commitSha.slice(0, 7)}</span>
          </Field>
          <Field label="Author">{d.commitAuthor ?? '—'}</Field>
          <Field label="Branch">
            {d.branch}
            {d.prNumber ? ` (PR #${d.prNumber})` : ''}
          </Field>
          <Field label="Trigger">{d.trigger}</Field>
          <Field label="Started">{d.startedAt ? new Date(d.startedAt).toLocaleString() : '—'}</Field>
          <Field label="Duration">{duration(d.startedAt, d.finishedAt, now)}</Field>
          <Field label="Live URL">
            {d.url ? (
              <a className="underline" href={d.url} target="_blank" rel="noreferrer">
                {d.url}
              </a>
            ) : (
              '—'
            )}
          </Field>
          {d.rollbackReason && <Field label="Rollback reason">{d.rollbackReason}</Field>}
        </CardContent>
      </Card>

      {d.status === 'FAILED' && d.errorMessage && (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive">Deployment failed</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="whitespace-pre-wrap break-all font-mono text-xs">{d.errorMessage}</pre>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Steps</CardTitle>
        </CardHeader>
        <CardContent>
          <DeploymentStepper steps={d.steps} now={now} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Logs</CardTitle>
          <div role="tablist" aria-label="Logs" className="flex gap-1 rounded-md border p-1">
            {(
              [
                ['build', 'Build log'],
                ['runtime', 'Runtime logs'],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={logTab === tab}
                onClick={() => setLogTab(tab)}
                className={`rounded px-3 py-1 text-sm transition-colors ${
                  logTab === tab ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {logTab === 'build' ? (
            <BuildLog lines={lines} waiting={d.status === 'PENDING'} />
          ) : (
            <RuntimeLogs deploymentId={d.id} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
