'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { listProjects } from './api';

export function ProjectsList() {
  const router = useRouter();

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
      <Card>
        <CardContent className="space-y-4 p-6">
          <p className="text-destructive">
            Could not load projects: {error instanceof Error ? error.message : 'Unknown error'}
          </p>
          <Button onClick={() =>void refetch()}>Retry</Button>
        </CardContent>
      </Card>
    );
  }

  const projects = data?.data ?? [];

  if (projects.length === 0) {
    return (
      <Card>
        <CardContent className="p-6">
          <EmptyState
            title="No projects yet"
            description="Create your first project to start deploying."
            action={
              <Button onClick={() => router.push('/projects/new')}>New project</Button>
            }
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Projects</h1>
          <p className="text-sm text-muted-foreground">
            {data?.meta?.total ?? projects.length} project{projects.length === 1 ? '' : 's'}
          </p>
        </div>
        <Button onClick={() => router.push('/projects/new')}>New project</Button>
      </div>

      <Card>
        <CardContent className="p-0">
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
                    <Link href={`/projects/${project.id}`} className="font-medium hover:underline">
                      {project.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">{project.slug}</div>
                  </TableCell>
                  <TableCell>{project.repoFullName}</TableCell>
                  <TableCell>{project.defaultBranch}</TableCell>
                  <TableCell>{project.framework ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={project.status === 'ACTIVE' ? 'default' : 'secondary'}>
                      {project.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{new Date(project.updatedAt).toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}