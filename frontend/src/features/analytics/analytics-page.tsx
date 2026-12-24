'use client';

import { Skeleton } from '@deploycraft/ui';
import { AnalyticsFilters } from './analytics-filters';
import { MetricCards } from './metric-cards';
import { UsageCharts } from './usage-charts';
import { useAnalytics } from './use-analytics';

export function AnalyticsPageContent() {
  const analytics = useAnalytics();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <p className="text-sm text-muted-foreground">DORA metrics and usage for your project.</p>
      </div>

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
        <p className="text-sm text-destructive">Could not load projects.</p>
      ) : null}
      {!analytics.projectsQuery.isLoading && analytics.projects.length === 0 ? (
        <p className="text-sm text-muted-foreground">No projects yet.</p>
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