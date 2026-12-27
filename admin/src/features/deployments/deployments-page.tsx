import type { AdminDeploymentRow } from '@deploycraft/shared';
import {
  DataTable,
  FilterSelect,
  ListToolbar,
  Pagination,
  useListParams,
  useListQuery,
  type Column,
} from '@/components/list';
import { PageHeader } from '@/components/page-header';
import { StatusBadge, type Tone } from '@/components/status-badge';
import { listAdminDeployments } from './api';
import { UserFilter } from './user-filter';

const STATUS: Record<AdminDeploymentRow['status'], { label: string; tone: Tone }> = {
  PENDING: { label: 'Queued', tone: 'neutral' },
  BUILDING: { label: 'Building', tone: 'info' },
  SUCCESS: { label: 'Ready', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  ROLLED_BACK: { label: 'Rolled back', tone: 'warning' },
};

const TRIGGERS: Record<AdminDeploymentRow['trigger'], string> = {
  PUSH: 'Git push',
  MANUAL: 'Manual',
  ENV_CHANGE: 'Env change',
  CRON: 'Cron',
  ROLLBACK: 'Rollback',
  REDEPLOY: 'Redeploy',
  PR: 'Pull request',
};

const STATUS_OPTIONS = Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }));
const TRIGGER_OPTIONS = Object.entries(TRIGGERS).map(([value, label]) => ({ value, label }));

const ownerName = (u: AdminDeploymentRow['project']['user']) =>
  u.name ?? u.email ?? `User #${u.id}`;

/** How long the build ran: "1m 24s", or nothing while it has not finished. */
function duration(d: AdminDeploymentRow) {
  if (!d.startedAt || !d.finishedAt) return d.status === 'BUILDING' ? 'Running' : '—';
  const seconds = Math.max(
    0,
    Math.round((Date.parse(d.finishedAt) - Date.parse(d.startedAt)) / 1000),
  );
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Every user's deployments, newest first, with a filter for one user. */
export function AdminDeploymentsPage() {
  const list = useListParams({
    sort: 'createdAt',
    filters: ['user', 'status', 'trigger'] as const,
  });
  const deployments = useListQuery(['admin', 'deployments'], list.apiQuery, listAdminDeployments);
  const rows = deployments.data?.data;

  // A user chosen before a reload is named from the rows, which all belong to that user.
  const shownOwner = rows?.find((d) => String(d.project.user.id) === list.filters.user)?.project
    .user;

  const columns: Column<AdminDeploymentRow>[] = [
    {
      key: 'status',
      header: 'Status',
      sortKey: 'status',
      cell: (d) => (
        <StatusBadge tone={STATUS[d.status].tone} title={d.errorMessage ?? undefined}>
          {STATUS[d.status].label}
        </StatusBadge>
      ),
    },
    {
      key: 'project',
      header: 'Project',
      sortKey: 'project',
      cell: (d) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{d.project.name}</p>
          <p className="truncate text-xs text-muted-foreground">{d.environment.name}</p>
        </div>
      ),
    },
    {
      key: 'commit',
      header: 'Commit',
      sortKey: 'branch',
      cell: (d) => (
        <div className="max-w-72 min-w-0">
          <p className="truncate" title={d.commitMessage ?? undefined}>
            {d.commitMessage ?? <span className="text-muted-foreground">No message</span>}
          </p>
          <p className="truncate font-mono text-xs text-muted-foreground">
            {d.branch} · {d.commitSha.slice(0, 7)}
          </p>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'User',
      sortKey: 'owner',
      cell: (d) => (
        <button
          type="button"
          onClick={() => list.setFilter('user', String(d.project.user.id))}
          title="Show only this user's deployments"
          className="min-w-0 rounded text-left outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <span className="block truncate">{ownerName(d.project.user)}</span>
          {d.project.user.name && (
            <span className="block truncate text-xs text-muted-foreground">
              {d.project.user.email}
            </span>
          )}
        </button>
      ),
    },
    {
      key: 'trigger',
      header: 'Trigger',
      cell: (d) => <span className="text-muted-foreground">{TRIGGERS[d.trigger]}</span>,
    },
    {
      key: 'duration',
      header: 'Duration',
      align: 'right',
      cell: (d) => <span className="font-mono text-xs tabular-nums">{duration(d)}</span>,
    },
    {
      key: 'createdAt',
      header: 'Created',
      sortKey: 'createdAt',
      firstOrder: 'desc',
      cell: (d) => (
        <span className="whitespace-nowrap text-muted-foreground">{when(d.createdAt)}</span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        icon="rocket"
        title="Deployments"
        description="Every deployment by every user, newest first."
      />
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Search project, branch, commit or user"
        active={list.activeFilters + (list.search ? 1 : 0)}
        onClear={list.clearFilters}
      >
        <UserFilter
          value={list.filters.user}
          onChange={(id) => list.setFilter('user', id)}
          fallbackLabel={shownOwner && ownerName(shownOwner)}
        />
        <FilterSelect
          label="Status"
          allLabel="All statuses"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={STATUS_OPTIONS}
        />
        <FilterSelect
          label="Trigger"
          allLabel="All triggers"
          value={list.filters.trigger}
          onChange={(v) => list.setFilter('trigger', v)}
          options={TRIGGER_OPTIONS}
        />
      </ListToolbar>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(d) => d.id}
        sort={list.sort}
        order={list.order}
        onSort={list.toggleSort}
        loading={deployments.isPending}
        fetching={deployments.isFetching}
        error={deployments.isError ? deployments.error.message : undefined}
        empty={{
          icon: 'rocket',
          title: 'No deployments found',
          description: 'Try another search or clear the filters.',
        }}
      />
      {deployments.data && (
        <Pagination
          meta={deployments.data.meta}
          onPage={list.setPage}
          onLimit={list.setLimit}
          noun="deployments"
        />
      )}
    </>
  );
}
