'use client';

import {
  Badge,
  Button,
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { listDeployments, listProjects } from './api';
import { statusVariant } from './format';

/** T59: every pull-request deployment of one project. The project and page live in the URL. */
export function PreviewDeploymentsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const projects = useQuery({ queryKey: ['projects'], queryFn: listProjects });

  const page = Math.max(1, Number(params.get('page')) || 1);
  const projectId = Number(params.get('project')) || projects.data?.data[0]?.id;

  const previews = useQuery({
    queryKey: ['deployments', 'previews', projectId, page],
    queryFn: () => listDeployments(projectId!, { trigger: 'PR', page }),
    enabled: Boolean(projectId),
    placeholderData: keepPreviousData,
  });

  const go = (next: { project?: number; page?: number }) => {
    const query = new URLSearchParams(params.toString());
    if (next.project) query.set('project', String(next.project));
    query.set('page', String(next.page ?? 1));
    router.replace(`${pathname}?${query.toString()}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/deployments" className="text-sm text-muted-foreground">
            ← Deployments
          </Link>
          <h1 className="text-2xl font-semibold">Preview deployments</h1>
          <p className="text-sm text-muted-foreground">
            Each pull request gets its own deployment and preview URL.
          </p>
        </div>
        {projects.data && projects.data.data.length > 0 && (
          <select
            aria-label="Project"
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={projectId}
            onChange={(e) => go({ project: Number(e.target.value) })}
          >
            {projects.data.data.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {projects.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : projects.isError ? (
        <EmptyState title="Could not load projects" description={projects.error.message} />
      ) : !projects.data.data.length ? (
        <EmptyState title="No projects yet" description="Create a project first." />
      ) : previews.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : previews.isError ? (
        <EmptyState title="Could not load preview deployments" description={previews.error.message} />
      ) : !previews.data.data.length ? (
        <EmptyState
          title="No preview deployments"
          description="Open a pull request on this project's repository to get one."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>PR</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Commit</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Preview URL</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {previews.data.data.map((d) => (
                  <TableRow
                    key={d.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/deployments/${d.id}`)}
                  >
                    <TableCell className="font-medium">{d.prNumber ? `#${d.prNumber}` : '—'}</TableCell>
                    <TableCell>{d.branch}</TableCell>
                    <TableCell>
                      <div className="font-mono text-xs">{d.commitSha.slice(0, 7)}</div>
                      <div className="max-w-xs truncate text-xs text-muted-foreground">
                        {d.commitMessage ?? 'No message'}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(d.status)}>{d.status}</Badge>
                    </TableCell>
                    <TableCell>
                      {d.url ? (
                        <a
                          className="underline"
                          href={d.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Open preview
                        </a>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>{new Date(d.createdAt).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span>{previews.data.meta.total} preview deployments</span>
            <div className="flex gap-2">
              <Button variant="outline" disabled={page <= 1} onClick={() => go({ page: page - 1 })}>
                Previous
              </Button>
              <Button
                variant="outline"
                disabled={page >= previews.data.meta.totalPages}
                onClick={() => go({ page: page + 1 })}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
