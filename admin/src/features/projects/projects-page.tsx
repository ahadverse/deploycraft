import type { AdminProjectRow } from '@deploycraft/shared';
import { ConfirmDialog } from '@deploycraft/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  DataTable,
  FilterSelect,
  ListToolbar,
  Pagination,
  useListParams,
  useListQuery,
  type Column,
} from '@/components/list';
import { IconAction, RowActions } from '@/components/icon-action';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { listAdminProjects, setProjectEnabled } from './api';

const STATUSES = [
  { value: 'ACTIVE', label: 'Enabled' },
  { value: 'SUSPENDED', label: 'Disabled' },
];

/** T39: every project with its owner; disable / enable with confirmation. */
export function AdminProjectsPage() {
  const queryClient = useQueryClient();
  const list = useListParams({ sort: 'createdAt', filters: ['status'] as const });
  const [target, setTarget] = useState<AdminProjectRow>();

  const projects = useListQuery(['admin', 'projects'], list.apiQuery, listAdminProjects);

  const toggle = useMutation({
    mutationFn: (p: AdminProjectRow) => setProjectEnabled(p.id, p.status !== 'ACTIVE'),
    onSuccess: () => {
      setTarget(undefined);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'projects'] });
    },
  });

  const columns: Column<AdminProjectRow>[] = [
    {
      key: 'name',
      header: 'Project',
      sortKey: 'name',
      cell: (p) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{p.name}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">{p.slug}</p>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      sortKey: 'owner',
      cell: (p) => (
        <div className="min-w-0">
          <p className="truncate">{p.user.name ?? '—'}</p>
          <p className="truncate text-xs text-muted-foreground">{p.user.email ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'repo',
      header: 'Repository',
      sortKey: 'repo',
      cell: (p) => <span className="font-mono text-xs">{p.repoFullName}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortKey: 'status',
      cell: (p) => (
        <StatusBadge tone={p.status === 'ACTIVE' ? 'success' : 'danger'}>
          {p.status === 'ACTIVE' ? 'Enabled' : 'Disabled'}
        </StatusBadge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Created',
      sortKey: 'createdAt',
      firstOrder: 'desc',
      cell: (p) => (
        <span className="text-muted-foreground">{new Date(p.createdAt).toLocaleDateString()}</span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (p) => (
        <RowActions>
          <IconAction
            icon={p.status === 'ACTIVE' ? 'ban' : 'power'}
            label={p.status === 'ACTIVE' ? 'Disable project' : 'Enable project'}
            tone={p.status === 'ACTIVE' ? 'danger' : 'success'}
            onClick={() => {
              toggle.reset();
              setTarget(p);
            }}
          />
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        icon="folder"
        title="Projects"
        description="Every project on the platform and who owns it."
      />
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Search project, repository or owner"
        active={list.activeFilters + (list.search ? 1 : 0)}
        onClear={list.clearFilters}
      >
        <FilterSelect
          label="Status"
          allLabel="All statuses"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={STATUSES}
        />
      </ListToolbar>
      <DataTable
        columns={columns}
        rows={projects.data?.data}
        rowKey={(p) => p.id}
        sort={list.sort}
        order={list.order}
        onSort={list.toggleSort}
        loading={projects.isPending}
        fetching={projects.isFetching}
        error={projects.isError ? projects.error.message : undefined}
        empty={{
          icon: 'folder',
          title: 'No projects found',
          description: 'Try another search or clear the filters.',
        }}
      />
      {projects.data && (
        <Pagination
          meta={projects.data.meta}
          onPage={list.setPage}
          onLimit={list.setLimit}
          noun="projects"
        />
      )}

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(open) => !open && setTarget(undefined)}
        title={
          target?.status === 'ACTIVE'
            ? `Disable ${target.name}?`
            : `Enable ${target?.name ?? 'this project'}?`
        }
        description={
          target?.status === 'ACTIVE'
            ? 'New deployments of this project are refused.'
            : 'The owner can deploy it again.'
        }
        confirmLabel={target?.status === 'ACTIVE' ? 'Disable' : 'Enable'}
        destructive={target?.status === 'ACTIVE'}
        pending={toggle.isPending}
        error={toggle.error?.message}
        onConfirm={() => target && toggle.mutate(target)}
      />
    </>
  );
}
