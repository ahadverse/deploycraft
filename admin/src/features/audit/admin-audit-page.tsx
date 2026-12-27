import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
} from '@deploycraft/ui';
import { useState } from 'react';
import { Icon } from '@/components/icons';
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
import { adminAuditExportUrl, listAdminAuditLogs, type AdminAuditLog } from './api';

const ACTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'LOGIN',
  'LOGOUT',
  'SUSPEND',
  'RESUME',
  'PUBLISH',
  'ROLLBACK',
];
const RESOURCES = [
  'projects',
  'environments',
  'environment_variable',
  'deployments',
  'releases',
  'incidents',
  'domains',
  'crons',
  'users',
  'auth',
  'api_resource',
];
const ACTION_TONE: Record<string, Tone> = {
  CREATE: 'success',
  UPDATE: 'info',
  DELETE: 'danger',
  SUSPEND: 'warning',
  ROLLBACK: 'warning',
};
const FILTERS = ['action', 'resourceType', 'isAdmin', 'project', 'actor', 'from', 'to'] as const;

/** The date inputs give a day; the API wants a moment: the start, or the end, of that day. */
const dayBound = (day: string, end: boolean) =>
  day ? new Date(`${day}T${end ? '23:59:59.999' : '00:00:00'}`).toISOString() : '';

/** Every change across all users: search, filters, sorting and a CSV of what matches. */
export function AdminAuditPage() {
  const list = useListParams({ sort: 'ts', filters: FILTERS });
  const [selected, setSelected] = useState<AdminAuditLog>();

  // The URL keeps the days as typed; the API gets ISO times.
  const query = (() => {
    const params = new URLSearchParams(list.apiQuery);
    if (list.filters.from) params.set('from', dayBound(list.filters.from, false));
    if (list.filters.to) params.set('to', dayBound(list.filters.to, true));
    return params.toString();
  })();

  const logs = useListQuery(['admin', 'audit'], query, listAdminAuditLogs);

  const idFilter = (key: 'project' | 'actor', placeholder: string) => (
    <Input
      inputMode="numeric"
      aria-label={placeholder}
      placeholder={placeholder}
      value={list.filters[key]}
      onChange={(e) => list.setFilter(key, e.target.value.replace(/\D/g, ''))}
      className="h-9 w-28 rounded-lg bg-card shadow-xs"
    />
  );

  const columns: Column<AdminAuditLog>[] = [
    {
      key: 'ts',
      header: 'Time',
      sortKey: 'ts',
      firstOrder: 'desc',
      cell: (l) => (
        <span className="whitespace-nowrap tabular-nums">{new Date(l.ts).toLocaleString()}</span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      sortKey: 'actor',
      cell: (l) => (
        <span className="inline-flex items-center gap-2">
          <span className="tabular-nums">{l.actorId ? `#${l.actorId}` : '—'}</span>
          {l.isAdmin && <StatusBadge tone="info">Admin</StatusBadge>}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      sortKey: 'action',
      cell: (l) => <StatusBadge tone={ACTION_TONE[l.action] ?? 'neutral'}>{l.action}</StatusBadge>,
    },
    {
      key: 'resourceType',
      header: 'Resource',
      sortKey: 'resourceType',
      cell: (l) => (
        <span className="font-mono text-xs">
          {l.resourceType}
          {l.resourceId ? ` #${l.resourceId}` : ''}
        </span>
      ),
    },
    { key: 'project', header: 'Project', cell: (l) => (l.projectId ? `#${l.projectId}` : '—') },
    {
      key: 'ip',
      header: 'IP',
      cell: (l) => <span className="font-mono text-xs text-muted-foreground">{l.ip ?? '—'}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        icon="scroll"
        title="Audit log"
        description="Every change across all users. Click a row to see what changed."
        actions={
          <Button variant="outline" render={<a href={adminAuditExportUrl(query)} />}>
            <Icon name="download" /> Export CSV
          </Button>
        }
      />
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Search action, resource or IP"
        active={list.activeFilters + (list.search ? 1 : 0)}
        onClear={list.clearFilters}
      >
        <FilterSelect
          label="Action"
          allLabel="All actions"
          value={list.filters.action}
          onChange={(v) => list.setFilter('action', v)}
          options={ACTIONS.map((a) => ({
            value: a,
            label: a.charAt(0) + a.slice(1).toLowerCase(),
          }))}
        />
        <FilterSelect
          label="Resource"
          allLabel="All resources"
          value={list.filters.resourceType}
          onChange={(v) => list.setFilter('resourceType', v)}
          options={RESOURCES.map((r) => ({ value: r, label: r.replace('_', ' ') }))}
        />
        <FilterSelect
          label="Actor type"
          allLabel="Users and admins"
          value={list.filters.isAdmin}
          onChange={(v) => list.setFilter('isAdmin', v)}
          options={[
            { value: 'true', label: 'Admins only' },
            { value: 'false', label: 'Users only' },
          ]}
        />
        {idFilter('project', 'Project ID')}
        {idFilter('actor', 'Actor ID')}
        <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          <Input
            type="date"
            aria-label="From"
            value={list.filters.from}
            max={list.filters.to || undefined}
            onChange={(e) => list.setFilter('from', e.target.value)}
            className="h-9 w-38 rounded-lg bg-card shadow-xs"
          />
          to
          <Input
            type="date"
            aria-label="To"
            value={list.filters.to}
            min={list.filters.from || undefined}
            onChange={(e) => list.setFilter('to', e.target.value)}
            className="h-9 w-38 rounded-lg bg-card shadow-xs"
          />
        </div>
      </ListToolbar>
      <DataTable
        columns={columns}
        rows={logs.data?.data}
        rowKey={(l) => l.id}
        sort={list.sort}
        order={list.order}
        onSort={list.toggleSort}
        loading={logs.isPending}
        fetching={logs.isFetching}
        error={logs.isError ? logs.error.message : undefined}
        onRowClick={setSelected}
        empty={{
          icon: 'scroll',
          title: 'No entries found',
          description: 'Try another search or clear the filters.',
        }}
      />
      {logs.data && (
        <Pagination
          meta={logs.data.meta}
          onPage={list.setPage}
          onLimit={list.setLimit}
          noun="entries"
        />
      )}

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(undefined)}>
        <DialogContent className="sm:max-w-3xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {selected.action} · {selected.resourceType}
                  {selected.resourceId ? ` #${selected.resourceId}` : ''}
                </DialogTitle>
                <DialogDescription>
                  {new Date(selected.ts).toLocaleString()} · actor{' '}
                  {selected.actorId ? `#${selected.actorId}` : 'unknown'}
                  {selected.isAdmin ? ' (admin)' : ''} · {selected.ip ?? 'no IP'}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 md:grid-cols-2">
                {(['before', 'after'] as const).map((side) => (
                  <div key={side} className="min-w-0 space-y-1">
                    <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      {side}
                    </p>
                    <pre className="max-h-80 overflow-auto rounded-lg border bg-muted/50 p-3 text-xs">
                      {JSON.stringify(selected[side] ?? null, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
