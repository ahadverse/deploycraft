'use client';

import { useQuery } from '@tanstack/react-query';
import { FolderGit2, Plus } from 'lucide-react';
import Link from 'next/link';
import {
  Button,
  Card,
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { dateTime } from '@/lib/format';
import { listProjects } from './api';

export function ProjectsList() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['projects'],
    queryFn: () => listProjects(1, 100),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <EmptyState
        tone="error"
        title="Could not load projects"
        description={error instanceof Error ? error.message : 'Unknown error'}
        action={<Button onClick={() => void refetch()}>Retry</Button>}
      />
    );
  }

  const projects = data?.data ?? [];
  const total = data?.meta?.total ?? projects.length;
  const newProject = (
    <Button render={<Link href="/projects/new" />}>
      <Plus />
      New project
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={FolderGit2}
        title="Projects"
        description={
          total === 0
            ? 'Each project is one GitHub repository.'
            : `${total} project${total === 1 ? '' : 's'}, each from one GitHub repository.`
        }
        actions={projects.length > 0 && newProject}
      />

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Create your first project to start deploying."
          action={newProject}
        />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Repository</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead>Framework</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((project) => (
                <TableRow key={project.id}>
                  <TableCell>
                    <Link
                      href={`/projects/${project.id}`}
                      className="block font-medium hover:text-brand"
                    >
                      {project.name}
                    </Link>
                    <span className="text-xs text-muted-foreground">{project.slug}</span>
                  </TableCell>
                  <TableCell>{project.repoFullName}</TableCell>
                  <TableCell className="font-mono text-xs">{project.defaultBranch}</TableCell>
                  <TableCell>{project.framework ?? '—'}</TableCell>
                  <TableCell>
                    <StatusBadge status={project.status} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {dateTime(project.updatedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
