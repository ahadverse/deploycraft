'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { getDora, getUsage, listEnvironments, listProjects } from './api';

export function useAnalytics() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [period, setPeriod] = useState(30);
  const [environmentId, setEnvironmentId] = useState('');

  const projectsQuery = useQuery({
    queryKey: ['analytics-projects'],
    queryFn: listProjects,
  });
  const projects = projectsQuery.data?.data ?? [];
  const projectParam = Number(searchParams.get('project'));
  const projectId =
    projects.find((project) => project.id === projectParam)?.id ?? projects[0]?.id ?? 0;

  useEffect(() => {
    if (projectId && projectId !== projectParam) {
      router.replace(`${pathname}?project=${projectId}`);
    }
  }, [pathname, projectId, projectParam, router]);

  const environmentsQuery = useQuery({
    queryKey: ['analytics-environments', projectId],
    queryFn: () => listEnvironments(projectId),
    enabled: projectId > 0,
  });
  const environments = environmentsQuery.data ?? [];
  const productionEnvironment =
    environments.find((environment) => environment.name.toLowerCase().includes('prod')) ??
    environments[0];
  const selectedEnvironmentId =
    environments.find((environment) => environment.id === Number(environmentId))?.id ??
    productionEnvironment?.id ??
    0;

  const range = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - period * 24 * 60 * 60 * 1000);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [period]);

  const doraQuery = useQuery({
    queryKey: ['analytics-dora', projectId, selectedEnvironmentId, range],
    queryFn: () => getDora(projectId, selectedEnvironmentId, range.from, range.to),
    enabled: projectId > 0 && selectedEnvironmentId > 0,
  });
  const usageQuery = useQuery({
    queryKey: ['analytics-usage', projectId, range],
    queryFn: () => getUsage(projectId, range.from, range.to),
    enabled: projectId > 0,
  });

  const selectProject = (id: string) => {
    setEnvironmentId('');
    router.replace(`${pathname}?project=${id}`);
  };

  return {
    projects,
    environments,
    projectId,
    selectedEnvironmentId,
    period,
    setPeriod,
    setEnvironmentId,
    selectProject,
    projectsQuery,
    environmentsQuery,
    doraQuery,
    usageQuery,
  };
}