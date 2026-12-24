'use client';

import { Badge, Button, EmptyState, Input, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { listDeployments, listProjects } from './api';
import { statusVariant } from './format';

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
    queryFn: () => listDeployments(selected!, { status: status || undefined, branch: branch || undefined, page }),
    enabled: Boolean(selected),
  });
  const resetPage = (fn: () => void) => { fn(); setPage(1); };

  if (projects.isPending) return <Skeleton className="h-64 w-full" />;
  if (projects.isError) return <EmptyState title="Could not load projects" description="Sign in and try again." />;
  if (!projects.data.data.length) return <EmptyState title="No projects yet" description="Create a project first, then deployments will show here." />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <select className="h-9 rounded-md border bg-background px-3 text-sm" value={selected} onChange={(e) => resetPage(() => setProjectId(Number(e.target.value)))}>
          {projects.data.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="h-9 rounded-md border bg-background px-3 text-sm" value={status} onChange={(e) => resetPage(() => setStatus(e.target.value))}>
          <option value="">All statuses</option>
          {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Input className="w-48" placeholder="Branch" value={branch} onChange={(e) => resetPage(() => setBranch(e.target.value))} />
        {(status || branch) && <Button variant="ghost" onClick={() => resetPage(() => { setStatus(''); setBranch(''); })}>Clear</Button>}
      </div>
      {deployments.isPending ? <Skeleton className="h-64 w-full" /> : deployments.isError ? (
        <EmptyState title="Could not load deployments" description="Try again in a moment." />
      ) : !deployments.data?.data.length ? (
        <EmptyState title="No deployments" description="Nothing matches these filters yet." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader><TableRow><TableHead>Status</TableHead><TableHead>Commit</TableHead><TableHead>Branch</TableHead><TableHead>Trigger</TableHead><TableHead>Created</TableHead><TableHead>URL</TableHead></TableRow></TableHeader>
              <TableBody>
                {deployments.data.data.map((d) => (
                  <TableRow key={d.id} className="cursor-pointer" onClick={() => router.push(`/deployments/${d.id}`)}>
                    <TableCell><Badge variant={statusVariant(d.status)}>{d.status}</Badge></TableCell>
                    <TableCell><div className="font-medium">{d.commitMessage ?? 'No message'}</div><div className="text-xs text-muted-foreground">{d.commitSha.slice(0, 7)} · {d.commitAuthor ?? 'Unknown'}</div>{d.errorMessage && <div className="text-xs text-destructive">{d.errorMessage}</div>}</TableCell>
                    <TableCell>{d.branch}{d.prNumber ? ` #${d.prNumber}` : ''}</TableCell>
                    <TableCell>{d.trigger}</TableCell>
                    <TableCell>{new Date(d.createdAt).toLocaleString()}</TableCell>
                    <TableCell>{d.url ? <a className="underline" href={d.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Visit</a> : '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span>{deployments.data.meta.total} deployments</span>
            <div className="flex gap-2">
              <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button variant="outline" disabled={page >= deployments.data.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}