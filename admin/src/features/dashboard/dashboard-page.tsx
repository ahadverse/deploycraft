import type { AdminDashboard } from '@deploycraft/shared';
import { Button, cn, Skeleton } from '@deploycraft/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAdminSession } from '@/app/session';
import { Icon, type IconName } from '@/components/icons';
import { PageHeader } from '@/components/page-header';
import { DASHBOARD_RANGES, getDashboard, type DashboardRange } from './api';
import {
  BarList,
  ChartCard,
  DataGrid,
  formatDay,
  formatNumber,
  Legend,
  LineChart,
  NEUTRAL,
  SegmentedBar,
  SERIES,
  Sparkline,
  StackedColumns,
  STATUS,
  type Series,
} from './charts';

const DEPLOY_SERIES: Series[] = [
  { name: 'Succeeded', color: STATUS.good, icon: 'check' },
  { name: 'Failed', color: STATUS.critical, icon: 'xCircle' },
  { name: 'Other', color: NEUTRAL },
];
const GROWTH_SERIES: Series[] = [
  { name: 'New users', color: SERIES[0] },
  { name: 'New projects', color: SERIES[1] },
];
const STATUS_LABEL: Record<AdminDashboard['deploymentsByStatus'][number]['status'], string> = {
  PENDING: 'Queued',
  BUILDING: 'Building',
  SUCCESS: 'Ready',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  ROLLED_BACK: 'Rolled back',
};
/** Plans past the seventh share one "Other" part, so no hue is ever made up. */
const MAX_PLAN_PARTS = 7;

type Health = { tone: keyof typeof STATUS; icon: IconName; label: string };

/** Change against the window before this one, or nothing when there is no base to compare. */
function Delta({ now, before, days }: { now: number; before: number; days: number }) {
  if (before === 0) return null;
  const change = Math.round(((now - before) / before) * 100);
  const icon: IconName = change > 0 ? 'sortUp' : change < 0 ? 'sortDown' : 'sortNone';
  return (
    <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
      <Icon name={icon} className="size-3.5" />
      {change > 0 ? '+' : ''}
      {change}% vs previous {days} days
    </span>
  );
}

function HealthLabel({ health }: { health: Health }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
      <Icon name={health.icon} className="size-3.5" style={{ color: STATUS[health.tone] }} />
      {health.label}
    </span>
  );
}

function Tile({
  label,
  value,
  footer,
  to,
  className,
  children,
}: {
  label: string;
  value: ReactNode;
  footer?: ReactNode;
  to?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={cn('flex flex-col rounded-xl border bg-card p-5 shadow-xs', className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
        {to && (
          <Link
            to={to}
            aria-label={`Open ${label}`}
            className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Icon name="arrowUpRight" className="size-3.5" />
          </Link>
        )}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
      {children}
      {footer && (
        <div className="mt-auto space-y-1 pt-3 text-xs text-muted-foreground">{footer}</div>
      )}
    </section>
  );
}

function successHealth(rate: number | null): Health | undefined {
  if (rate === null) return undefined;
  if (rate >= 0.95) return { tone: 'good', icon: 'check', label: 'Healthy' };
  if (rate >= 0.8) return { tone: 'warning', icon: 'alert', label: 'Watch' };
  return { tone: 'critical', icon: 'xCircle', label: 'Poor' };
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the dashboard">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-64 rounded-xl sm:col-span-2 lg:row-span-2" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-30 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}

/** Platform totals and trends: deployments, growth, plans and the busiest projects. */
export function AdminDashboardPage() {
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get('days'));
  const days: DashboardRange = (DASHBOARD_RANGES as readonly number[]).includes(asked)
    ? (asked as DashboardRange)
    : 30;
  const session = useAdminSession();
  const can = (area: string) =>
    session.data?.role === 'SUPER_ADMIN' || Boolean(session.data?.permissions.includes(area));

  const dashboard = useQuery({
    queryKey: ['admin', 'dashboard', days],
    queryFn: () => getDashboard(days),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    meta: { inlineError: true },
  });

  const range = (
    <div
      className="flex rounded-lg border bg-card p-0.5 shadow-xs"
      role="group"
      aria-label="Time range"
    >
      {DASHBOARD_RANGES.map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={days === d}
          onClick={() => setParams(d === 30 ? {} : { days: String(d) }, { replace: true })}
          className={cn(
            'rounded-md px-3 py-1 text-sm font-medium transition-colors',
            days === d
              ? 'bg-foreground text-background'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {d} days
        </button>
      ))}
    </div>
  );

  const header = (
    <PageHeader
      icon="chart"
      title="Dashboard"
      description={`How the platform did over the last ${days} days (UTC).`}
      actions={range}
    />
  );

  if (dashboard.isPending) {
    return (
      <>
        {header}
        <DashboardSkeleton />
      </>
    );
  }
  if (dashboard.isError) {
    return (
      <>
        {header}
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-16 text-center shadow-xs">
          <Icon name="alert" className="size-6 text-muted-foreground" />
          <p className="font-medium">The dashboard could not be loaded</p>
          <p className="text-sm text-muted-foreground">{dashboard.error.message}</p>
          <Button variant="outline" size="sm" onClick={() => void dashboard.refetch()}>
            <Icon name="refresh" className="size-3.5" /> Try again
          </Button>
        </div>
      </>
    );
  }

  const data = dashboard.data;
  const labels = data.daily.map((d) => d.date);
  const perDay = data.daily.map((d) => d.succeeded + d.failed + d.other);
  const rate = data.deployments.successRate;
  const rateHealth = successHealth(rate);

  const planParts = data.usersByPlan.slice(0, MAX_PLAN_PARTS).map((p, i) => ({
    key: String(p.planId),
    label: p.plan,
    value: p.count,
    color: SERIES[i] ?? NEUTRAL,
  }));
  const restOfPlans = data.usersByPlan.slice(MAX_PLAN_PARTS).reduce((n, p) => n + p.count, 0);
  if (restOfPlans > 0)
    planParts.push({ key: 'other', label: 'Other plans', value: restOfPlans, color: NEUTRAL });

  return (
    <>
      {header}
      <div
        className={cn('space-y-6 transition-opacity', dashboard.isPlaceholderData && 'opacity-60')}
      >
        <div className="stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* The one hero figure: deployments in the window. */}
          <Tile
            label={`Deployments, last ${days} days`}
            to={can('projects') ? '/deployments' : undefined}
            value={<span className="text-5xl">{formatNumber(data.deployments.total)}</span>}
            className="sm:col-span-2 lg:row-span-2"
            footer={
              <>
                <Delta
                  now={data.deployments.total}
                  before={data.deployments.previousTotal}
                  days={days}
                />
                <p>
                  {formatNumber(data.deployments.succeeded)} succeeded ·{' '}
                  {formatNumber(data.deployments.failed)} failed ·{' '}
                  {formatNumber(data.deployments.inProgress)} in progress
                </p>
              </>
            }
          >
            <div className="mt-4">
              <Sparkline
                values={perDay}
                height={120}
                label={`Deployments per day, last ${days} days`}
              />
            </div>
          </Tile>
          <Tile
            label="Success rate"
            value={rate === null ? '—' : `${Math.round(rate * 100)}%`}
            to={can('projects') ? '/deployments?status=FAILED' : undefined}
            footer={
              <>
                {rateHealth && <HealthLabel health={rateHealth} />}
                <p>Of finished deployments</p>
              </>
            }
          />
          <Tile
            label="New users"
            value={formatNumber(data.users.new)}
            to={can('users') ? '/users' : undefined}
            footer={
              <>
                <Delta now={data.users.new} before={data.users.previousNew} days={days} />
                <p>
                  {formatNumber(data.users.total)} total · {formatNumber(data.users.suspended)}{' '}
                  suspended
                </p>
              </>
            }
          />
          <Tile
            label="New projects"
            value={formatNumber(data.projects.new)}
            to={can('projects') ? '/projects' : undefined}
            footer={
              <>
                <Delta now={data.projects.new} before={data.projects.previousNew} days={days} />
                <p>
                  {formatNumber(data.projects.total)} total · {formatNumber(data.projects.disabled)}{' '}
                  disabled
                </p>
              </>
            }
          />
          <Tile
            label="Needs attention"
            value={formatNumber(data.pendingReports + data.openIncidents)}
            to={can('reports') ? '/reports' : undefined}
            footer={
              <>
                <HealthLabel
                  health={
                    data.pendingReports > 0
                      ? {
                          tone: 'warning',
                          icon: 'alert',
                          label: `${data.pendingReports} reports to review`,
                        }
                      : { tone: 'good', icon: 'check', label: 'No reports waiting' }
                  }
                />
                <br />
                <HealthLabel
                  health={
                    data.openIncidents > 0
                      ? {
                          tone: 'critical',
                          icon: 'xCircle',
                          label: `${data.openIncidents} open incidents`,
                        }
                      : { tone: 'good', icon: 'check', label: 'No open incidents' }
                  }
                />
              </>
            }
          />
        </div>

        <div className="stagger grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartCard
            className="lg:col-span-2"
            title="Deployments per day"
            description="Every deployment, split by how it ended."
            legend={<Legend series={DEPLOY_SERIES} />}
            chart={
              <StackedColumns
                label={`Deployments per day over the last ${days} days`}
                labels={labels}
                series={DEPLOY_SERIES}
                values={data.daily.map((d) => [d.succeeded, d.failed, d.other])}
              />
            }
            table={
              <DataGrid
                head={['Day', 'Succeeded', 'Failed', 'Other', 'Total']}
                rows={[...data.daily]
                  .reverse()
                  .map((d) => [
                    formatDay(d.date, true),
                    d.succeeded,
                    d.failed,
                    d.other,
                    d.succeeded + d.failed + d.other,
                  ])}
              />
            }
          />
          <ChartCard
            title="By status"
            description={`Deployments in the last ${days} days.`}
            chart={
              data.deploymentsByStatus.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No deployments yet.
                </p>
              ) : (
                <BarList
                  items={data.deploymentsByStatus.map((s) => ({
                    key: s.status,
                    label: STATUS_LABEL[s.status],
                    value: s.count,
                  }))}
                />
              )
            }
            table={
              <DataGrid
                head={['Status', 'Deployments']}
                rows={data.deploymentsByStatus.map((s) => [STATUS_LABEL[s.status], s.count])}
              />
            }
          />
        </div>

        <div className="stagger grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartCard
            className="lg:col-span-2"
            title="Growth"
            description="New sign-ups and new projects per day."
            legend={<Legend series={GROWTH_SERIES} />}
            chart={
              <LineChart
                label={`New users and projects per day over the last ${days} days`}
                labels={labels}
                series={GROWTH_SERIES}
                values={[data.daily.map((d) => d.signups), data.daily.map((d) => d.projects)]}
              />
            }
            table={
              <DataGrid
                head={['Day', 'New users', 'New projects']}
                rows={[...data.daily]
                  .reverse()
                  .map((d) => [formatDay(d.date, true), d.signups, d.projects])}
              />
            }
          />
          <ChartCard
            title="Users by plan"
            description={`All ${formatNumber(data.users.total)} users.`}
            chart={<SegmentedBar parts={planParts} />}
            table={
              <DataGrid
                head={['Plan', 'Users']}
                rows={data.usersByPlan.map((p) => [p.plan, p.count])}
              />
            }
          />
        </div>

        <ChartCard
          title="Busiest projects"
          description={`Most deployments in the last ${days} days.`}
          chart={
            data.topProjects.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">No deployments yet.</p>
            ) : (
              <BarList
                items={data.topProjects.map((p) => ({
                  key: String(p.id),
                  label: (
                    <>
                      <span className="font-medium">{p.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{p.owner}</span>
                    </>
                  ),
                  value: p.deployments,
                  hint: p.failed ? `${formatNumber(p.failed)} failed` : undefined,
                }))}
              />
            )
          }
          table={
            <DataGrid
              head={['Project', 'Owner', 'Deployments', 'Failed']}
              rows={data.topProjects.map((p) => [p.name, p.owner, p.deployments, p.failed])}
            />
          }
        />
      </div>
    </>
  );
}
