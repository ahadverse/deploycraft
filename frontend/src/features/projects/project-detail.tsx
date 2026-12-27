'use client';

import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import { Settings } from 'lucide-react';
import Link from 'next/link';
import { getProject, listProjectEnvironments } from './api';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase text-muted-foreground">{label}</p>
      <div className="font-medium break-words">{children}</div>
    </div>
  );
}

/** Loads the project once for the overview and the settings page. */
export function useProject(id: number) {
  return useQuery({
    queryKey: ['project', id],
    queryFn: () => getProject(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

/** T37: project overview with its environments. */
export function ProjectDetail({ id }: { id: number }) {
  const project = useProject(id);
  const environments = useQuery({
    queryKey: ['project-envs', id],
    queryFn: () => listProjectEnvironments(id),
    enabled: Number.isInteger(id) && id > 0,
  });

  if (!Number.isInteger(id) || id <= 0) {
    return <EmptyState title="Project not found" description="The link is not valid." />;
  }
  if (project.isPending) return <Skeleton className="h-64 w-full" />;
  if (project.isError) {
    return (
      <EmptyState
        title="Could not load the project"
        description={project.error.message}
        action={
          <Button variant="outline" onClick={() => void project.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }

  const p = project.data;
  return (
    <div className="space-y-6">
      <Link href="/projects" className="text-sm text-muted-foreground">
        ← Projects
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="min-w-0 text-2xl font-semibold break-words">{p.name}</h1>
            <Badge variant={p.status === 'ACTIVE' ? 'default' : 'secondary'}>{p.status}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{p.slug}</p>
        </div>
        <Button variant="outline" render={<Link href={`/projects/${p.id}/settings`} />}>
          <Settings className="size-4" /> Settings
        </Button>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Repository">
            <a className="underline" href={`https://github.com/${p.repoFullName}`} target="_blank" rel="noreferrer">
              {p.repoFullName}
            </a>
          </Field>
          <Field label="Default branch">{p.defaultBranch}</Field>
          <Field label="Framework">{p.framework ?? '—'}</Field>
          <Field label="Updated">{new Date(p.updatedAt).toLocaleString()}</Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>Environments</CardTitle>
          <Button
            variant="outline"
            size="sm"
            render={<Link href={`/projects/${p.id}/settings?tab=environments`} />}
          >
            Manage
          </Button>
        </CardHeader>
        <CardContent>
          {environments.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : environments.isError ? (
            <p className="text-sm text-destructive">{environments.error.message}</p>
          ) : environments.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No environments.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Live deployment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {environments.data.map((env) => (
                  <TableRow key={env.id}>
                    <TableCell className="font-medium">{env.name}</TableCell>
                    <TableCell>{env.branch}</TableCell>
                    <TableCell>
                      <Badge variant={env.status === 'HEALTHY' ? 'default' : env.status === 'DOWN' ? 'destructive' : 'outline'}>
                        {env.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {env.currentDeploymentId ? (
                        <Link className="underline" href={`/deployments/${env.currentDeploymentId}`}>
                          #{env.currentDeploymentId}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
