'use client';

import {
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Pager } from '@/components/pager';
import { StatusBadge } from '@/components/status-badge';
import { dateTime, statusLabel } from '@/lib/format';
import { listDeployments, listProjects } from './api';

const statuses = ['PENDING', 'BUILDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'ROLLED_BACK'];

export function DeploymentHistory() {
  const router = useRouter();
  const [projectId, setProjectId] = useState<number>();
  const [status, setStatus] = useState('');
  const [branch, setBranch] = useState('');
  const [page, setPage] = useState(1);
  const projects = useQuery({ queryKey: ['projects'], queryFn: listProjects });
  const selected = projectId ?? projects.data?.data[0]?.id;
  const deployments = useQuery({
    queryKey: ['deployments', selected, status, branch, page],
    queryFn: () =>
      listDeployments(selected!, {
        status: status || undefined,
        branch: branch || undefined,
        page,
      }),
    enabled: Boolean(selected),
  });
  const resetPage = (fn: () => void) => {
    fn();
    setPage(1);
  };

  if (projects.isPending) return <Skeleton className="h-64 w-full" />;
  if (projects.isError)
    return (
      <EmptyState
        tone="error"
        title="Could not load projects"
        description="Sign in and try again."
      />
    );
  if (!projects.data.data.length)
    return (
      <EmptyState
        title="No projects yet"
        description="Create a project first, then deployments will show here."
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Select
          aria-label="Project"
          value={selected}
          onChange={(e) => resetPage(() => setProjectId(Number(e.target.value)))}
        >
          {projects.data.data.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Status"
          value={status}
          onChange={(e) => resetPage(() => setStatus(e.target.value))}
        >
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </Select>
        <Input
          className="w-48"
          aria-label="Branch"
          placeholder="Branch"
          value={branch}
          onChange={(e) => resetPage(() => setBranch(e.target.value))}
        />
        {(status || branch) && (
          <Button
            variant="ghost"
            onClick={() =>
              resetPage(() => {
                setStatus('');
                setBranch('');
              })
            }
          >
            Clear
          </Button>
        )}
      </div>
      {deployments.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : deployments.isError ? (
        <EmptyState
          tone="error"
          title="Could not load deployments"
          description="Try again in a moment."
        />
      ) : !deployments.data?.data.length ? (
        <EmptyState title="No deployments" description="Nothing matches these filters yet." />
      ) : (
        <>
          <Card className="py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead>Commit</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Trigger</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>URL</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deployments.data.data.map((d) => (
                  <TableRow
                    key={d.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/deployments/${d.id}`)}
                  >
                    <TableCell>
                      <StatusBadge status={d.status} />
                    </TableCell>
                    <TableCell className="max-w-md">
                      <Link
                        href={`/deployments/${d.id}`}
                        className="block truncate font-medium hover:text-brand"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {d.commitMessage ?? 'No message'}
                      </Link>
                      <div className="truncate text-xs text-muted-foreground">
                        <span className="font-mono">{d.commitSha.slice(0, 7)}</span> ·{' '}
                        {d.commitAuthor ?? 'Unknown'}
                      </div>
                      {d.errorMessage && (
                        <div className="truncate text-xs text-destructive" title={d.errorMessage}>
                          {d.errorMessage.split('\n')[0]}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {d.branch}
                      {d.prNumber ? ` #${d.prNumber}` : ''}
                    </TableCell>
                    <TableCell>{statusLabel(d.trigger)}</TableCell>
                    <TableCell className="text-muted-foreground">{dateTime(d.createdAt)}</TableCell>
                    <TableCell>
                      {d.url ? (
                        <a
                          className="font-medium text-brand hover:underline"
                          href={d.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Visit
                        </a>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <Pager
            page={page}
            hasNext={page < deployments.data.meta.totalPages}
            onPage={setPage}
            summary={`${deployments.data.meta.total} deployments`}
          />
        </>
      )}
    </div>
  );
}
