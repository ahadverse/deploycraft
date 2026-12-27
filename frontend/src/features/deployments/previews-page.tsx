'use client';

import {
  Card,
  EmptyState,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { GitPullRequest } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { Pager } from '@/components/pager';
import { StatusBadge } from '@/components/status-badge';
import { dateTime } from '@/lib/format';
import { listDeployments, listProjects } from './api';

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
      <PageHeader
        icon={GitPullRequest}
        back={{ href: '/deployments', label: 'Deployments' }}
        title="Preview deployments"
        description="Each pull request gets its own deployment and preview URL."
        actions={
          projects.data &&
          projects.data.data.length > 0 && (
            <Select
              aria-label="Project"
              value={projectId}
              onChange={(e) => go({ project: Number(e.target.value) })}
            >
              {projects.data.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )
        }
      />

      {projects.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : projects.isError ? (
        <EmptyState
          tone="error"
          title="Could not load projects"
          description={projects.error.message}
        />
      ) : !projects.data.data.length ? (
        <EmptyState title="No projects yet" description="Create a project first." />
      ) : previews.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : previews.isError ? (
        <EmptyState
          tone="error"
          title="Could not load preview deployments"
          description={previews.error.message}
        />
      ) : !previews.data.data.length ? (
        <EmptyState
          title="No preview deployments"
          description="Open a pull request on this project's repository to get one."
        />
      ) : (
        <>
          <Card className="py-0">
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
                    <TableCell className="font-medium">
                      <Link
                        href={`/deployments/${d.id}`}
                        className="hover:text-brand"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {d.prNumber ? `#${d.prNumber}` : '—'}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{d.branch}</TableCell>
                    <TableCell>
                      <div className="font-mono text-xs">{d.commitSha.slice(0, 7)}</div>
                      <div className="max-w-xs truncate text-xs text-muted-foreground">
                        {d.commitMessage ?? 'No message'}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={d.status} />
                    </TableCell>
                    <TableCell>
                      {d.url ? (
                        <a
                          className="font-medium text-brand hover:underline"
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
                    <TableCell className="text-muted-foreground">{dateTime(d.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <Pager
            page={page}
            hasNext={page < previews.data.meta.totalPages}
            onPage={(next) => go({ page: next })}
            summary={`${previews.data.meta.total} preview deployments`}
          />
        </>
      )}
    </div>
  );
}
