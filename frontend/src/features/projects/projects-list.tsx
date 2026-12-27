'use client';

import { useQuery } from '@tanstack/react-query';
import { FolderGit2, Plus } from 'lucide-react';
import Link from 'next/link';
import { Button, EmptyState, Skeleton } from '@deploycraft/ui';
import { PageHeader } from '@/components/page-header';
import { listProjects } from './api';
import { ProjectCard } from './project-card';

const GRID = 'stagger grid gap-5 sm:grid-cols-2 xl:grid-cols-3';
/** A picture is taken within a minute after the build, which may take ten. */
const PICTURE_WAIT_MS = 10 * 60_000;

export function ProjectsList() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['projects'],
    queryFn: () => listProjects(1, 100),
    // While something is about to change on a card: a build is running, or its picture is due.
    refetchInterval: (query) =>
      query.state.data?.data.some(
        ({ lastDeployment: last, previewAt }) =>
          last &&
          (['PENDING', 'BUILDING'].includes(last.status) ||
            (!previewAt && Date.now() - Date.parse(last.createdAt) < PICTURE_WAIT_MS)),
      )
        ? 8000
        : false,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className={GRID}>
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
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
        <div className={GRID}>
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}
