'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EmptyState, Label, Select, Skeleton } from '@deploycraft/ui';
import { Clock } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import {
  createCron,
  deleteCron,
  listCrons,
  listEnvironments,
  listProjects,
  updateCron,
  type CronJobItem,
} from './api';
import { CronForm } from './cron-form';
import { CronList } from './cron-list';
import { CronRuns } from './cron-runs';

export function CronsPageContent() {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState(0);
  const [environmentId, setEnvironmentId] = useState(0);
  const [editing, setEditing] = useState<CronJobItem | null>(null);
  const [runsFor, setRunsFor] = useState<CronJobItem | null>(null);

  const projectsQuery = useQuery({ queryKey: ['cron-projects'], queryFn: listProjects });
  const projects = projectsQuery.data?.data ?? [];
  const selectedProjectId =
    projects.find((project) => project.id === projectId)?.id ?? projects[0]?.id ?? 0;

  const environmentsQuery = useQuery({
    queryKey: ['cron-environments', selectedProjectId],
    queryFn: () => listEnvironments(selectedProjectId),
    enabled: selectedProjectId > 0,
  });
  const environments = environmentsQuery.data ?? [];
  const selectedEnvironmentId =
    environments.find((environment) => environment.id === environmentId)?.id ??
    environments[0]?.id ??
    0;

  const cronsQuery = useQuery({
    queryKey: ['crons', selectedEnvironmentId],
    queryFn: () => listCrons(selectedEnvironmentId),
    enabled: selectedEnvironmentId > 0,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['crons', selectedEnvironmentId] });
  };

  const createMutation = useMutation({
    mutationFn: (data: { schedule: string; target: string }) =>
      createCron(selectedEnvironmentId, data),
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({
      cronId,
      data,
    }: {
      cronId: number;
      data: { schedule?: string; enabled?: boolean };
    }) => updateCron(cronId, data),
    onSuccess: () => {
      setEditing(null);
      invalidate();
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (cronId: number) => deleteCron(cronId),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Clock}
        title="Cron jobs"
        description="URLs that DeployCraft calls for you on a schedule."
      />

      <div className="flex flex-wrap gap-3">
        <div className="min-w-0 max-w-full space-y-1.5">
          <Label htmlFor="cron-project">Project</Label>
          <Select
            id="cron-project"
            value={selectedProjectId || ''}
            onChange={(event) => {
              setProjectId(Number(event.target.value));
              setEnvironmentId(0);
            }}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0 max-w-full space-y-1.5">
          <Label htmlFor="cron-environment">Environment</Label>
          <Select
            id="cron-environment"
            value={selectedEnvironmentId || ''}
            onChange={(event) => setEnvironmentId(Number(event.target.value))}
          >
            {environments.map((environment) => (
              <option key={environment.id} value={environment.id}>
                {environment.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {projectsQuery.isLoading ? <Skeleton className="h-32 w-full" /> : null}
      {!projectsQuery.isLoading && projects.length === 0 ? (
        <EmptyState title="No projects yet" description="Create a project first." />
      ) : null}
      {selectedProjectId > 0 && !environmentsQuery.isLoading && environments.length === 0 ? (
        <p className="text-sm text-muted-foreground">This project has no environment yet.</p>
      ) : null}
      {cronsQuery.isError ? (
        <p className="text-sm text-destructive">Could not load cron jobs.</p>
      ) : null}

      {selectedEnvironmentId > 0 ? (
        <CronForm
          key={editing?.id ?? 'new'}
          editing={editing}
          isSaving={createMutation.isPending || updateMutation.isPending}
          onCreate={(data) => createMutation.mutate(data)}
          onUpdate={(cronId, schedule) => updateMutation.mutate({ cronId, data: { schedule } })}
          onCancelEdit={() => setEditing(null)}
        />
      ) : null}

      <CronList
        crons={cronsQuery.data ?? []}
        isLoading={cronsQuery.isLoading}
        onToggle={(cron) =>
          updateMutation.mutate({ cronId: cron.id, data: { enabled: !cron.enabled } })
        }
        onEdit={setEditing}
        onDelete={(cron) => {
          if (window.confirm(`Delete cron job ${cron.schedule}?`)) {
            deleteMutation.mutate(cron.id);
          }
        }}
        onShowRuns={setRunsFor}
      />

      {runsFor ? <CronRuns cron={runsFor} onClose={() => setRunsFor(null)} /> : null}
    </div>
  );
}
