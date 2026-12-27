'use client';

import { EmptyState, Skeleton } from '@deploycraft/ui';
import { BarChart3 } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { AnalyticsFilters } from './analytics-filters';
import { MetricCards } from './metric-cards';
import { UsageCharts } from './usage-charts';
import { useAnalytics } from './use-analytics';

export function AnalyticsPageContent() {
  const analytics = useAnalytics();

  return (
    <div className="space-y-6">
      <PageHeader
        icon={BarChart3}
        title="Analytics"
        description="How often you deploy, how fast, and how often it breaks."
      />

      <AnalyticsFilters
        projects={analytics.projects}
        environments={analytics.environments}
        projectId={analytics.projectId}
        environmentId={analytics.selectedEnvironmentId}
        period={analytics.period}
        onProjectChange={analytics.selectProject}
        onEnvironmentChange={analytics.setEnvironmentId}
        onPeriodChange={analytics.setPeriod}
      />

      {analytics.projectsQuery.isLoading ? <Skeleton className="h-32 w-full" /> : null}
      {analytics.projectsQuery.isError ? (
        <EmptyState tone="error" title="Could not load projects" />
      ) : null}
      {!analytics.projectsQuery.isLoading && analytics.projects.length === 0 ? (
        <EmptyState title="No projects yet" description="Create a project first." />
      ) : null}
      {analytics.projectId > 0 &&
      !analytics.environmentsQuery.isLoading &&
      analytics.environments.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          This project has no environment, so DORA metrics are unavailable.
        </p>
      ) : null}
      {analytics.doraQuery.isError ? (
        <p className="text-sm text-destructive">Could not load DORA metrics.</p>
      ) : null}

      <MetricCards
        dora={analytics.doraQuery.data}
        period={analytics.period}
        isLoading={analytics.doraQuery.isLoading}
      />
      <UsageCharts usage={analytics.usageQuery.data} />
    </div>
  );
}
