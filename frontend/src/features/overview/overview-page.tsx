'use client';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { statusVariant } from '@/features/deployments';
import { getOverview, type Overview } from './api';

const when = (iso: string) => new Date(iso).toLocaleString();

function Metric({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{detail}</CardContent>
    </Card>
  );
}

function Metrics({ data }: { data: Overview }) {
  const today = data.deploymentsToday;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Metric label="Projects" value={data.projects} detail="Connected to GitHub" />
      <Metric
        label="Deployments today"
        value={today.total}
        detail={`${today.succeeded} succeeded · ${today.inProgress} in progress · ${today.failed} failed`}
      />
      <Metric
        label="Open incidents"
        value={data.openIncidents}
        detail={data.openIncidents === 0 ? 'All clear' : 'Open, investigating or mitigated'}
      />
    </div>
  );
}

function RecentDeployments({ items }: { items: Overview['recentDeployments'] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Latest deployments</CardTitle>
        <CardDescription>Across all your projects</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState title="No deployments yet" description="Push to a connected branch to deploy." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="pb-3 font-medium">Project</th>
                  <th className="pb-3 font-medium">Commit</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 text-right font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {items.map((d) => (
                  <tr key={d.id} className="border-b last:border-0">
                    <td className="py-3">
                      <Link href={`/deployments/${d.id}`} className="font-medium hover:underline">
                        {d.project.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">{d.environment.name}</div>
                    </td>
                    <td className="py-3">
                      <div className="max-w-64 truncate">{d.commitMessage ?? '—'}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {d.branch} · {d.commitSha.slice(0, 7)}
                      </div>
                    </td>
                    <td className="py-3">
                      <Badge variant={statusVariant(d.status)}>{d.status}</Badge>
                    </td>
                    <td className="py-3 text-right text-muted-foreground">{when(d.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Button variant="outline" size="sm" render={<Link href="/deployments" />}>
            See all deployments
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function RecentReleases({ items }: { items: Overview['recentReleases'] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Latest releases</CardTitle>
        <CardDescription>Newest first</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {items.length === 0 ? (
          <EmptyState title="No releases yet" />
        ) : (
          items.map((r) => (
            <Link
              key={r.id}
              href={`/releases/${r.id}`}
              className="flex items-center justify-between gap-3 rounded-md hover:bg-muted/50"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  <span className="font-mono">{r.version}</span>
                  {r.title ? ` · ${r.title}` : ''}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.project.name} · {when(r.publishedAt ?? r.createdAt)}
                </p>
              </div>
              <Badge variant={r.status === 'RELEASED' ? 'default' : 'outline'}>{r.status}</Badge>
            </Link>
          ))
        )}
      </CardContent>
    </Card>
  );
}

/** The home page (/): real counts and the latest activity. */
export function OverviewPage() {
  const overview = useQuery({ queryKey: ['overview'], queryFn: getOverview });

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="text-sm text-muted-foreground">
            Your projects, deployments, releases and incidents at a glance.
          </p>
        </div>
        <Button render={<Link href="/projects" />}>View projects</Button>
      </div>

      {overview.isPending ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : overview.isError ? (
        <EmptyState
          title="Could not load the overview"
          description={overview.error.message}
          action={<Button onClick={() => void overview.refetch()}>Try again</Button>}
        />
      ) : (
        <>
          <Metrics data={overview.data} />
          <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            <RecentDeployments items={overview.data.recentDeployments} />
            <RecentReleases items={overview.data.recentReleases} />
          </div>
        </>
      )}
    </div>
  );
}
