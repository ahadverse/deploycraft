import type { AdminUserRow } from '@deploycraft/shared';
import { ConfirmDialog, Label, Textarea } from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { Initials, StatusBadge } from '@/components/status-badge';
import { listPlanOptions, listUsers, startImpersonation, suspendUser, unsuspendUser } from './api';

const STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
];
const ROLES = [
  { value: 'USER', label: 'User' },
  { value: 'SUB_ADMIN', label: 'Sub-admin' },
  { value: 'SUPER_ADMIN', label: 'Super admin' },
];
const roleLabel = (role: string) => ROLES.find((r) => r.value === role)?.label ?? role;

/** T39: users with search, filters, sorting, suspend and unsuspend. */
export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const list = useListParams({ sort: 'createdAt', filters: ['status', 'role', 'plan'] as const });
  const [target, setTarget] = useState<{ user: AdminUserRow; action: 'suspend' | 'unsuspend' }>();
  const [reason, setReason] = useState('');
  const [viewing, setViewing] = useState<AdminUserRow>();

  const users = useListQuery(['admin', 'users'], list.apiQuery, listUsers);
  const plans = useQuery({
    queryKey: ['admin', 'plan-options'],
    queryFn: listPlanOptions,
    meta: { silent: true },
    retry: false,
  });

  const action = useMutation({
    mutationFn: () =>
      target!.action === 'suspend'
        ? suspendUser(target!.user.id, reason.trim())
        : unsuspendUser(target!.user.id),
    onSuccess: () => {
      close();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });
  const impersonate = useMutation({
    mutationFn: ({ user }: { user: AdminUserRow; tab: Window | null }) =>
      startImpersonation(user.id),
    onSuccess: ({ url }, { tab }) => {
      setViewing(undefined);
      if (tab) tab.location.href = url;
      else window.open(url, '_blank');
    },
    onError: (_error, { tab }) => tab?.close(),
  });

  const close = () => {
    setTarget(undefined);
    setReason('');
    action.reset();
  };

  const columns: Column<AdminUserRow>[] = [
    {
      key: 'user',
      header: 'User',
      sortKey: 'name',
      cell: (u) => (
        <div className="flex items-center gap-3">
          <Initials text={u.name ?? u.email ?? '?'} />
          <div className="min-w-0">
            <p className="truncate font-medium">{u.name ?? 'No name'}</p>
            <p className="truncate text-xs text-muted-foreground">{u.email ?? '—'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      sortKey: 'role',
      cell: (u) =>
        u.platformRole === 'USER' ? (
          <span className="text-muted-foreground">User</span>
        ) : (
          <StatusBadge tone="info">{roleLabel(u.platformRole)}</StatusBadge>
        ),
    },
    { key: 'plan', header: 'Plan', sortKey: 'plan', cell: (u) => u.plan.name },
    {
      key: 'status',
      header: 'Status',
      sortKey: 'status',
      cell: (u) => (
        <StatusBadge
          tone={u.status === 'ACTIVE' ? 'success' : 'danger'}
          title={u.suspendedReason ?? undefined}
        >
          {u.status === 'ACTIVE' ? 'Active' : 'Suspended'}
        </StatusBadge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Joined',
      sortKey: 'createdAt',
      firstOrder: 'desc',
      cell: (u) => (
        <span className="text-muted-foreground">{new Date(u.createdAt).toLocaleDateString()}</span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (u) => (
        <RowActions>
          {u.platformRole === 'USER' && (
            <IconAction
              icon="logIn"
              label="Log in as user"
              onClick={() => {
                impersonate.reset();
                setViewing(u);
              }}
            />
          )}
          {u.platformRole !== 'SUPER_ADMIN' &&
            (u.status === 'ACTIVE' ? (
              <IconAction
                icon="ban"
                label="Suspend user"
                tone="danger"
                onClick={() => setTarget({ user: u, action: 'suspend' })}
              />
            ) : (
              <IconAction
                icon="circleCheck"
                label="Unsuspend user"
                tone="success"
                onClick={() => setTarget({ user: u, action: 'unsuspend' })}
              />
            ))}
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        icon="users"
        title="Users"
        description="Everyone with an account: search, filter and suspend."
      />
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Search name or email"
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
        <FilterSelect
          label="Role"
          allLabel="All roles"
          value={list.filters.role}
          onChange={(v) => list.setFilter('role', v)}
          options={ROLES}
        />
        {plans.data && (
          <FilterSelect
            label="Plan"
            allLabel="All plans"
            value={list.filters.plan}
            onChange={(v) => list.setFilter('plan', v)}
            options={plans.data.data.map((p) => ({ value: String(p.id), label: p.name }))}
          />
        )}
      </ListToolbar>
      <DataTable
        columns={columns}
        rows={users.data?.data}
        rowKey={(u) => u.id}
        sort={list.sort}
        order={list.order}
        onSort={list.toggleSort}
        loading={users.isPending}
        fetching={users.isFetching}
        error={users.isError ? users.error.message : undefined}
        empty={{
          icon: 'users',
          title: 'No users found',
          description: 'Try another search or clear the filters.',
        }}
      />
      {users.data && (
        <Pagination
          meta={users.data.meta}
          onPage={list.setPage}
          onLimit={list.setLimit}
          noun="users"
        />
      )}

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(open) => !open && close()}
        title={
          target?.action === 'suspend'
            ? `Suspend ${target.user.name ?? target.user.email}?`
            : 'Unsuspend this user?'
        }
        description={
          target?.action === 'suspend'
            ? 'The user can no longer deploy. Their sites keep running.'
            : `${target?.user.name ?? target?.user.email ?? 'The user'} becomes active again.`
        }
        confirmLabel={target?.action === 'suspend' ? 'Suspend' : 'Unsuspend'}
        destructive={target?.action === 'suspend'}
        pending={action.isPending}
        disabled={target?.action === 'suspend' && !reason.trim()}
        error={action.error?.message}
        onConfirm={() => action.mutate()}
      >
        {target?.action === 'suspend' && (
          <div className="space-y-1">
            <Label htmlFor="suspend-reason">Reason</Label>
            <Textarea
              id="suspend-reason"
              value={reason}
              maxLength={1000}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(viewing)}
        onOpenChange={(open) => !open && setViewing(undefined)}
        title={`Log in as ${viewing?.name ?? viewing?.email ?? 'this user'}?`}
        description="Their dashboard opens in a new tab, exactly as they see it. You can look but not change anything, for up to an hour. This is recorded in the audit log."
        confirmLabel="Open their dashboard"
        pending={impersonate.isPending}
        error={impersonate.error?.message}
        onConfirm={() => {
          // The tab opens now, while the click still counts, so no popup blocker stops it.
          if (viewing) impersonate.mutate({ user: viewing, tab: window.open('', '_blank') });
        }}
      />
    </>
  );
}
