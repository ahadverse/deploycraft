'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Skeleton,
} from '@deploycraft/ui';
import { getProject } from './api';
import { CompareEnvironments } from './compare-environments';
import { EnvVariablesEditor } from './env-variables-editor';

type Tab = 'overview' | 'env' | 'compare';

export function ProjectDetail({ id }: { id: number }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');

  const { data: project, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['project', id],
    queryFn: () => getProject(id),
    enabled: Number.isFinite(id) && id > 0,
  });

  if (!Number.isFinite(id) || id <= 0) {
    return (
      <Card>
        <CardContent className="space-y-4 p-6">
          <p className="text-destructive">Invalid project id.</p>
          <Button variant="outline" onClick={() => router.push('/projects')}>
            Back to projects
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="space-y-4 p-6">
          <p className="text-destructive">
            Could not load project: {error instanceof Error ? error.message : 'Unknown error'}
          </p>
          <div className="flex gap-2">
            <Button onClick={() => void refetch()}>Retry</Button>
            <Button variant="outline" onClick={() => router.push('/projects')}>
              Back to projects
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!project) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{project.name}</h1>
          <p className="text-sm text-muted-foreground">{project.slug}</p>
        </div>
        <Badge variant={project.status === 'ACTIVE' ? 'default' : 'secondary'}>
          {project.status}
        </Badge>
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          variant={tab === 'overview' ? 'default' : 'outline'}
          onClick={() => setTab('overview')}
        >
          Overview
        </Button>
        <Button
          type="button"
          variant={tab === 'env' ? 'default' : 'outline'}
          onClick={() => setTab('env')}
        >
          Environment variables
        </Button>
        <Button
          type="button"
          variant={tab === 'compare' ? 'default' : 'outline'}
          onClick={() => setTab('compare')}
        >
          Compare
        </Button>
      </div>

      {tab === 'overview' && (
        <Card>
          <CardContent className="grid gap-4 p-6 md:grid-cols-2">
            <div>
              <p className="text-xs uppercase text-muted-foreground">Repository</p>
              <p className="font-medium">{project.repoFullName}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">Default branch</p>
              <p className="font-medium">{project.defaultBranch}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">Framework</p>
              <p className="font-medium">{project.framework ?? '—'}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">Node version</p>
              <p className="font-medium">{project.nodeVersion ?? '—'}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">Build command</p>
              <p className="font-medium">{project.buildCommand ?? '—'}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">Output directory</p>
              <p className="font-medium">{project.outputDirectory ?? '—'}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">Created</p>
              <p className="font-medium">{new Date(project.createdAt).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">Updated</p>
              <p className="font-medium">{new Date(project.updatedAt).toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'env' && <EnvVariablesEditor projectId={project.id} />}

      {tab === 'compare' && <CompareEnvironments projectId={project.id} />}
    </div>
  );
}