import type { AdminSubAdminRow } from '@deploycraft/shared';
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@deploycraft/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Icon } from '@/components/icons';
import { Spinner } from '@/components/loading';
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
import { AREAS, createSubAdmin, listSubAdmins, removeSubAdmin, updateSubAdmin } from './api';

const KEY = ['admin', 'sub-admins'];
const MIN_PASSWORD = 12;

function AreaPicker({ value, onChange }: { value: string[]; onChange: (areas: string[]) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Can open</legend>
      <div className="grid grid-cols-2 gap-2">
        {AREAS.map((area) => (
          <label key={area.value} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={value.includes(area.value)}
              onChange={(e) =>
                onChange(
                  e.target.checked ? [...value, area.value] : value.filter((v) => v !== area.value),
                )
              }
            />
            {area.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** T52: sub-admin accounts, their areas, and removing them. Super admins only. */
export function AdminSubAdminsPage() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  const list = useListParams({ sort: 'createdAt', filters: ['area'] as const });
  const subAdmins = useListQuery([...KEY], list.apiQuery, listSubAdmins);

  // Add
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  // Edit / remove
  const [editing, setEditing] = useState<AdminSubAdminRow>();
  const [editAreas, setEditAreas] = useState<string[]>([]);
  const [newPassword, setNewPassword] = useState('');
  const [removing, setRemoving] = useState<AdminSubAdminRow>();

  const add = useMutation({
    mutationFn: () =>
      createSubAdmin({ name: name.trim(), email: email.trim(), password, permissions: areas }),
    onSuccess: () => {
      setAdding(false);
      setName('');
      setEmail('');
      setPassword('');
      setAreas([]);
      void refresh();
    },
  });
  const edit = useMutation({
    mutationFn: () =>
      updateSubAdmin(editing!.id, {
        permissions: editAreas,
        ...(newPassword ? { password: newPassword } : {}),
      }),
    onSuccess: () => {
      setEditing(undefined);
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => removeSubAdmin(id),
    onSuccess: () => {
      setRemoving(undefined);
      void refresh();
    },
  });

  const openEdit = (row: AdminSubAdminRow) => {
    edit.reset();
    setEditing(row);
    setEditAreas(row.permissions);
    setNewPassword('');
  };
  const addReady = name.trim() && email.trim() && password.length >= MIN_PASSWORD;

  const columns: Column<AdminSubAdminRow>[] = [
    {
      key: 'name',
      header: 'Sub-admin',
      sortKey: 'name',
      cell: (s) => (
        <div className="flex items-center gap-3">
          <Initials text={s.name ?? s.email ?? '?'} />
          <p className="truncate font-medium">{s.name ?? '—'}</p>
        </div>
      ),
    },
    { key: 'email', header: 'Email', sortKey: 'email', cell: (s) => s.email ?? '—' },
    {
      key: 'areas',
      header: 'Can open',
      cell: (s) => (
        <div className="flex flex-wrap gap-1">
          {s.permissions.length === 0 ? (
            <span className="text-muted-foreground">Audit log only</span>
          ) : (
            s.permissions.map((p) => (
              <StatusBadge key={p} tone="info">
                {AREAS.find((a) => a.value === p)?.label ?? p}
              </StatusBadge>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'lastLoginAt',
      header: 'Last sign-in',
      sortKey: 'lastLoginAt',
      firstOrder: 'desc',
      cell: (s) => (
        <span className="text-muted-foreground">
          {s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleString() : 'Never'}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Added',
      sortKey: 'createdAt',
      firstOrder: 'desc',
      cell: (s) => (
        <span className="text-muted-foreground">{new Date(s.createdAt).toLocaleDateString()}</span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (s) => (
        <RowActions>
          <IconAction icon="pencil" label="Edit access" onClick={() => openEdit(s)} />
          <IconAction
            icon="userMinus"
            label="Remove sub-admin"
            tone="danger"
            onClick={() => setRemoving(s)}
          />
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        icon="shield"
        title="Sub-admins"
        description="Separate admin accounts that can open only the areas you allow."
        actions={
          <Button
            onClick={() => {
              add.reset();
              setAdding(true);
            }}
          >
            <Icon name="plus" /> Add sub-admin
          </Button>
        }
      />
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Search name or email"
        active={list.activeFilters + (list.search ? 1 : 0)}
        onClear={list.clearFilters}
      >
        <FilterSelect
          label="Area"
          allLabel="Any area"
          value={list.filters.area}
          onChange={(v) => list.setFilter('area', v)}
          options={AREAS}
        />
      </ListToolbar>
      <DataTable
        columns={columns}
        rows={subAdmins.data?.data}
        rowKey={(s) => s.id}
        sort={list.sort}
        order={list.order}
        onSort={list.toggleSort}
        loading={subAdmins.isPending}
        fetching={subAdmins.isFetching}
        error={subAdmins.isError ? subAdmins.error.message : undefined}
        empty={{
          icon: 'shield',
          title: list.search || list.activeFilters ? 'No sub-admins found' : 'No sub-admins yet',
          description: 'A sub-admin gets its own sign-in and only the areas you allow.',
        }}
      />
      {subAdmins.data && (
        <Pagination
          meta={subAdmins.data.meta}
          onPage={list.setPage}
          onLimit={list.setLimit}
          noun="sub-admins"
        />
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add sub-admin</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (addReady) add.mutate();
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="sa-name">Name</Label>
              <Input
                id="sa-name"
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sa-email">Email (their admin sign-in)</Label>
              <Input
                id="sa-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sa-password">Password</Label>
              <Input
                id="sa-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                At least {MIN_PASSWORD} characters. Give it to them in person; they can change it
                later.
              </p>
            </div>
            <AreaPicker value={areas} onChange={setAreas} />
            {add.isError && <p className="text-sm text-destructive">{add.error.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!addReady || add.isPending}>
                {add.isPending && <Spinner />} Add
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editing?.name ?? editing?.email}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPassword || newPassword.length >= MIN_PASSWORD) edit.mutate();
            }}
          >
            <AreaPicker value={editAreas} onChange={setEditAreas} />
            <div className="space-y-1">
              <Label htmlFor="sa-new-password">New password (optional)</Label>
              <Input
                id="sa-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Setting one signs them out everywhere.
              </p>
            </div>
            {edit.isError && <p className="text-sm text-destructive">{edit.error.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(undefined)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  edit.isPending || (newPassword.length > 0 && newPassword.length < MIN_PASSWORD)
                }
              >
                {edit.isPending && <Spinner />} Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(undefined)}
        title={`Remove ${removing?.name ?? removing?.email ?? 'this sub-admin'}?`}
        description="Their admin sign-in stops working at once."
        confirmLabel="Remove"
        destructive
        pending={remove.isPending}
        error={remove.error?.message}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </>
  );
}
