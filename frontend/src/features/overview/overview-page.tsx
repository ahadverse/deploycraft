'use client';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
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
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FolderGit2, Home, Rocket, Siren } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { StatusBadge } from '@/components/status-badge';
import { dateTime } from '@/lib/format';
import { getOverview, type Overview } from './api';

function Metrics({ data }: { data: Overview }) {
  const today = data.deploymentsToday;
  return (
    <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard
        icon={FolderGit2}
        label="Projects"
        value={data.projects}
        detail="Connected to GitHub"
      />
      <StatCard
        icon={Rocket}
        label="Deployments today"
        value={today.total}
        detail={`${today.succeeded} succeeded · ${today.inProgress} in progress · ${today.failed} failed`}
      />
      <StatCard
        icon={Siren}
        label="Open incidents"
        value={data.openIncidents}
        detail={data.openIncidents === 0 ? 'All clear' : 'Open, investigating or mitigated'}
      />
    </div>
  );
}

/** A list card's title, with the link to the whole list on the right. */
function ListHeader({ title, text, href }: { title: string; text: string; href: string }) {
  return (
    <CardHeader className="flex items-start justify-between gap-3">
      <div className="space-y-1">
        <CardTitle>{title}</CardTitle>
        <CardDescription>{text}</CardDescription>
      </div>
      <Button variant="ghost" size="sm" render={<Link href={href} />}>
        View all
        <ArrowRight />
      </Button>
    </CardHeader>
  );
}

function RecentDeployments({ items }: { items: Overview['recentDeployments'] }) {
  return (
    <Card className={items.length ? 'pb-0' : undefined}>
      <ListHeader title="Latest deployments" text="Across all your projects" href="/deployments" />
      {items.length === 0 ? (
        <CardContent>
          <EmptyState
            title="No deployments yet"
            description="Push to a connected branch to deploy."
          />
        </CardContent>
      ) : (
        <CardContent className="border-t px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>Commit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    <Link
                      href={`/deployments/${d.id}`}
                      className="block max-w-48 truncate font-medium hover:text-brand"
                    >
                      {d.project.name}
                    </Link>
                    <span className="text-xs text-muted-foreground">{d.environment.name}</span>
                  </TableCell>
                  <TableCell>
                    <span className="block max-w-56 truncate">{d.commitMessage ?? '—'}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {d.branch} · {d.commitSha.slice(0, 7)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={d.status} />
                  </TableCell>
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
  );
}

function RecentReleases({ items }: { items: Overview['recentReleases'] }) {
  return (
    <Card className={items.length ? 'pb-0' : undefined}>
      <ListHeader title="Latest releases" text="Newest first" href="/releases" />
      {items.length === 0 ? (
        <CardContent>
          <EmptyState title="No releases yet" />
        </CardContent>
      ) : (
        <CardContent className="divide-y border-t px-0">
          {items.map((r) => (
            <Link
              key={r.id}
              href={`/releases/${r.id}`}
              className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/50"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">
                  <span className="font-mono">{r.version}</span>
                  {r.title ? ` · ${r.title}` : ''}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.project.name} · {dateTime(r.publishedAt ?? r.createdAt)}
                </p>
              </div>
              <StatusBadge status={r.status} />
            </Link>
          ))}
        </CardContent>
      )}
    </Card>
  );
}

/** The home page (/): real counts and the latest activity. */
export function OverviewPage() {
  const overview = useQuery({ queryKey: ['overview'], queryFn: getOverview });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Home}
        title="Overview"
        description="Your projects, deployments, releases and incidents at a glance."
        actions={<Button render={<Link href="/projects/new" />}>New project</Button>}
      />

      {overview.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : overview.isError ? (
        <EmptyState
          tone="error"
          title="Could not load the overview"
          description={overview.error.message}
          action={<Button onClick={() => void overview.refetch()}>Try again</Button>}
        />
      ) : (
        <>
          <Metrics data={overview.data} />
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[1.7fr_1fr]">
            <RecentDeployments items={overview.data.recentDeployments} />
            <RecentReleases items={overview.data.recentReleases} />
          </div>
        </>
      )}
    </div>
  );
}
