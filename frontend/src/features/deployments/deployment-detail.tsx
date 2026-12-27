'use client';

import { subscribeToEvents } from '@deploycraft/api-client';
import { MALWARE_FOUND } from '@deploycraft/shared';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '@deploycraft/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, KeyRound, Rocket } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Detail, Details } from '@/components/details';
import { MalwareNotice } from '@/components/malware-notice';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { TabBar } from '@/components/tab-bar';
import { dateTime, statusLabel } from '@/lib/format';
import { getDeployment } from './api';
import { BuildLog, type LogLine } from './build-log';
import { DeploymentActions } from './deployment-actions';
import { DeploymentStepper } from './deployment-stepper';
import { RuntimeLogs } from './runtime-logs';
import { duration, RUNNING_STATUSES } from './format';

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

const LOG_TABS = [
  { id: 'build', label: 'Build log' },
  { id: 'runtime', label: 'Runtime logs' },
] as const;

/** Why it failed: the reason first, what the log said last folded under it. */
function FailureCard({ projectId, message }: { projectId: number; message: string }) {
  const [reason = message, ...rest] = message.split('\n');
  const tail = rest.join('\n').trim();
  return (
    <Card className="ring-destructive/40">
      <CardHeader>
        <CardTitle className="text-destructive">Deployment failed</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="font-medium wrap-break-word">{reason}</p>
        {/environment variables/i.test(reason) && (
          <Button render={<Link href={`/projects/${projectId}/settings?tab=env`} />}>
            <KeyRound />
            Add environment variables
          </Button>
        )}
        {tail && (
          <details className="group">
            <summary className="w-fit text-sm text-muted-foreground hover:text-foreground">
              End of the log
            </summary>
            <pre className="mt-2 rounded-lg bg-destructive/5 p-3 font-mono text-xs break-all whitespace-pre-wrap">
              {tail}
            </pre>
          </details>
        )}
      </CardContent>
    </Card>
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

  if (!valid)
    return (
      <EmptyState tone="error" title="Deployment not found" description="The link is not valid." />
    );
  if (deployment.isPending) return <Skeleton className="h-96 w-full" />;
  if (deployment.isError) {
    return (
      <EmptyState
        tone="error"
        title="Could not load the deployment"
        description={deployment.error.message}
      />
    );
  }

  const d = deployment.data;
  const live = d.environment.currentDeploymentId === d.id;
  // The first line of the reason names the files.
  const malware = d.errorMessage?.startsWith(MALWARE_FOUND)
    ? d.errorMessage
        .split('\n')[0]!
        .slice(MALWARE_FOUND.length + 2)
        .split(', ')
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Rocket}
        back={{ href: '/deployments', label: 'Deployments' }}
        title={d.commitMessage ?? 'No commit message'}
        badge={
          <>
            <StatusBadge status={d.status} />
            {live && <StatusBadge status="ACTIVE">Live</StatusBadge>}
          </>
        }
        description={`${d.projectName} · ${d.environment.name} · #${d.id}`}
        actions={
          <>
            {live && d.url && (
              <Button render={<a href={d.url} target="_blank" rel="noreferrer" />}>
                <ExternalLink />
                Visit site
              </Button>
            )}
            <DeploymentActions deployment={d} />
          </>
        }
      />

      <Card>
        <CardContent>
          <Details>
            <Detail label="Commit">
              <span className="font-mono">{d.commitSha.slice(0, 7)}</span>
            </Detail>
            <Detail label="Author">{d.commitAuthor ?? '—'}</Detail>
            <Detail label="Branch">
              {d.branch}
              {d.prNumber ? ` (PR #${d.prNumber})` : ''}
            </Detail>
            <Detail label="Trigger">{statusLabel(d.trigger)}</Detail>
            <Detail label="Started">{dateTime(d.startedAt)}</Detail>
            <Detail label="Duration">{duration(d.startedAt, d.finishedAt, now)}</Detail>
            <Detail label="Live URL">
              {d.url ? (
                <a
                  className="text-brand hover:underline"
                  href={d.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {d.url}
                </a>
              ) : (
                '—'
              )}
            </Detail>
            {d.rollbackReason && <Detail label="Rollback reason">{d.rollbackReason}</Detail>}
          </Details>
        </CardContent>
      </Card>

      {malware ? (
        <MalwareNotice files={malware} />
      ) : (
        d.status === 'FAILED' &&
        d.errorMessage && <FailureCard projectId={d.projectId} message={d.errorMessage} />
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
        <CardHeader>
          <CardTitle>Logs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <TabBar label="Logs" tabs={LOG_TABS} value={logTab} onChange={setLogTab} />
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
