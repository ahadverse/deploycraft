'use client';

import { Button, EmptyState, Skeleton } from '@deploycraft/ui';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { DomainsPanel } from '@/features/domains';
import { useState } from 'react';
import { CompareEnvironments } from './compare-environments';
import { EnvironmentsManager } from './environments-manager';
import { EnvVariablesEditor } from './env-variables-editor';
import { ProjectDangerZone } from './project-danger-zone';
import { useProject } from './project-detail';
import { ProjectGeneralForm } from './project-general-form';

const TABS = [
  { id: 'general', label: 'General' },
  { id: 'environments', label: 'Environments' },
  { id: 'env', label: 'Environment variables' },
  { id: 'compare', label: 'Compare' },
  { id: 'domains', label: 'Domains' },
  { id: 'danger', label: 'Danger zone' },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** T37: /projects/[id]/settings. */
export function ProjectSettings({ id }: { id: number }) {
  const project = useProject(id);
  // ?tab=environments opens that tab, e.g. from the project overview.
  const asked = useSearchParams().get('tab');
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t.id === asked)?.id ?? 'general');

  if (!Number.isInteger(id) || id <= 0) {
    return <EmptyState title="Project not found" description="The link is not valid." />;
  }
  if (project.isPending) return <Skeleton className="h-64 w-full" />;
  if (project.isError) {
    return <EmptyState title="Could not load the project" description={project.error.message} />;
  }

  const p = project.data;
  return (
    <div className="space-y-6">
      <Link href={`/projects/${p.id}`} className="text-sm text-muted-foreground">
        ← {p.name}
      </Link>
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Button key={t.id} variant={tab === t.id ? 'default' : 'outline'} onClick={() => setTab(t.id)}>
            {t.label}
          </Button>
        ))}
      </div>
      {tab === 'general' && <ProjectGeneralForm key={p.updatedAt} project={p} />}
      {tab === 'environments' && <EnvironmentsManager projectId={p.id} />}
      {tab === 'env' && <EnvVariablesEditor projectId={p.id} />}
      {tab === 'compare' && <CompareEnvironments projectId={p.id} />}
      {tab === 'domains' && <DomainsPanel projectId={p.id} />}
      {tab === 'danger' && <ProjectDangerZone project={p} />}
    </div>
  );
}
