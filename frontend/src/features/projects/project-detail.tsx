'use client';

import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FolderGit2, KeyRound, Rocket, Settings } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Detail, Details } from '@/components/details';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { ProjectUsage } from '@/features/analytics';
import { createDeployment, listDeployments, RUNNING_STATUSES } from '@/features/deployments';
import { dateTime, statusLabel } from '@/lib/format';
import { getProject, listProjectEnvironments } from './api';

/** Loads the project once for the overview and the settings page. */
export function useProject(id: number) {
  return useQuery({
    queryKey: ['project', id],
    queryFn: () => getProject(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

/** Starts a deployment of an environment's branch and opens its live log. */
function useDeploy(projectId: number) {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (environmentId: number) => createDeployment(projectId, environmentId),
    onSuccess: (deployment) => {
      void queryClient.invalidateQueries({ queryKey: ['deployments'] });
      router.push(`/deployments/${deployment.id}`);
    },
    onError: (error) => toast.error(error.message),
  });
}

/** T37: a project's address, its latest deployments, and the button that starts a new one. */
export function ProjectDetail({ id }: { id: number }) {
  const valid = Number.isInteger(id) && id > 0;
  const project = useProject(id);
  const environments = useQuery({
    queryKey: ['project-envs', id],
    queryFn: () => listProjectEnvironments(id),
    enabled: valid,
  });
  const deployments = useQuery({
    queryKey: ['deployments', id, 'latest'],
    queryFn: () => listDeployments(id, {}),
    enabled: valid,
    refetchInterval: (query) =>
      query.state.data?.data.some((d) => RUNNING_STATUSES.includes(d.status)) ? 4000 : false,
  });
  const deploy = useDeploy(id);

  if (!valid) {
    return (
      <EmptyState tone="error" title="Project not found" description="The link is not valid." />
    );
  }
  if (project.isPending || environments.isPending) return <Skeleton className="h-64 w-full" />;
  if (project.isError || environments.isError) {
    return (
      <EmptyState
        tone="error"
        title="Could not load the project"
        description={(project.error ?? environments.error)?.message}
        action={
          <Button
            variant="outline"
            onClick={() => {
              void project.refetch();
              void environments.refetch();
            }}
          >
            Retry
          </Button>
        }
      />
    );
  }

  const p = project.data;
  const production =
    environments.data.find((env) => env.name === 'production') ?? environments.data[0];
  const live = Boolean(production?.currentDeploymentId);
  const latest = deployments.data?.data.slice(0, 8) ?? [];
  const deployButton = production && (
    <Button disabled={deploy.isPending} onClick={() => deploy.mutate(production.id)}>
      <Rocket />
      {deploy.isPending ? 'Starting…' : 'Deploy'}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={FolderGit2}
        back={{ href: '/projects', label: 'Projects' }}
        title={p.name}
        badge={
          live ? (
            <StatusBadge status="ACTIVE">Live</StatusBadge>
          ) : (
            <StatusBadge status="IDLE">Not deployed</StatusBadge>
          )
        }
        description={
          live && production ? (
            <a
              className="inline-flex items-center gap-1.5 text-brand hover:underline"
              href={production.url}
              target="_blank"
              rel="noreferrer"
            >
              {production.url.replace(/^https?:\/\//, '')}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          ) : (
            p.repoFullName
          )
        }
        actions={
          <>
            <Button variant="outline" render={<Link href={`/projects/${p.id}/settings?tab=env`} />}>
              <KeyRound />
              Environment variables
            </Button>
            <Button variant="outline" render={<Link href={`/projects/${p.id}/settings`} />}>
              <Settings />
              Settings
            </Button>
            {deployButton}
          </>
        }
      />

      <Card>
        <CardContent>
          <Details>
            <Detail label="Repository">
              <a
                className="text-brand hover:underline"
                href={`https://github.com/${p.repoFullName}`}
                target="_blank"
                rel="noreferrer"
              >
                {p.repoFullName}
              </a>
            </Detail>
            <Detail label="Branch">{production?.branch ?? p.defaultBranch}</Detail>
            <Detail label="Framework">{p.framework ?? 'Detected at build'}</Detail>
            <Detail label="Address">
              {production ? production.url.replace(/^https?:\/\//, '') : '—'}{' '}
              <Link
                className="text-brand hover:underline"
                href={`/projects/${p.id}/settings?tab=domains`}
              >
                Change
              </Link>
            </Detail>
          </Details>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Usage</h2>
          <Link className="text-sm text-brand hover:underline" href={`/analytics?project=${p.id}`}>
            See the charts
          </Link>
        </div>
        <ProjectUsage projectId={p.id} />
      </section>

      <Card className={latest.length ? 'pb-0' : undefined}>
        <CardHeader>
          <CardTitle>Latest deployments</CardTitle>
        </CardHeader>
        {deployments.isPending ? (
          <CardContent>
            <Skeleton className="h-24" />
          </CardContent>
        ) : deployments.isError ? (
          <CardContent>
            <p className="text-sm text-destructive">{deployments.error.message}</p>
          </CardContent>
        ) : latest.length === 0 ? (
          <CardContent>
            <EmptyState
              title="Not deployed yet"
              description={`Deploy now, or push to ${production?.branch ?? p.defaultBranch}.`}
              action={deployButton}
            />
          </CardContent>
        ) : (
          <CardContent className="border-t px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead>Commit</TableHead>
                  <TableHead>Started by</TableHead>
                  <TableHead className="text-right">When</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {latest.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell>
                      <StatusBadge status={d.status} />
                    </TableCell>
                    <TableCell className="max-w-md">
                      <Link
                        href={`/deployments/${d.id}`}
                        className="block truncate font-medium hover:text-brand"
                      >
                        {d.commitMessage?.split('\n')[0] ?? 'No message'}
                      </Link>
                      <span className="font-mono text-xs text-muted-foreground">
                        {d.branch} · {d.commitSha.slice(0, 7)}
                      </span>
                      {d.errorMessage && (
                        <span className="block truncate text-xs text-destructive">
                          {d.errorMessage.split('\n')[0]}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{statusLabel(d.trigger)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {dateTime(d.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        )}
      </Card>

      {environments.data.length > 1 && (
        <Card className="pb-0">
          <CardHeader className="flex items-center justify-between gap-3">
            <CardTitle>Environments</CardTitle>
            <Button
              variant="outline"
              size="sm"
              render={<Link href={`/projects/${p.id}/settings?tab=environments`} />}
            >
              Manage
            </Button>
          </CardHeader>
          <CardContent className="border-t px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Live deployment</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {environments.data.map((env) => (
                  <TableRow key={env.id}>
                    <TableCell className="font-medium">{env.name}</TableCell>
                    <TableCell className="font-mono text-xs">{env.branch}</TableCell>
                    <TableCell>
                      <StatusBadge status={env.status} />
                    </TableCell>
                    <TableCell>
                      {env.currentDeploymentId ? (
                        <Link
                          className="text-brand hover:underline"
                          href={`/deployments/${env.currentDeploymentId}`}
                        >
                          #{env.currentDeploymentId}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={deploy.isPending}
                        onClick={() => deploy.mutate(env.id)}
                      >
                        Deploy
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
