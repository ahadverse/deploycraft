import type { AdminUserRow } from '@deploycraft/shared';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@deploycraft/ui';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FilterSelect, Pagination } from '@/components/pagination';
import { listUsers, suspendUser, unsuspendUser } from './api';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
];

/** T39: users with search, status filter, suspend and unsuspend. */
export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<{ user: AdminUserRow; action: 'suspend' | 'unsuspend' }>();
  const [reason, setReason] = useState('');

  const users = useQuery({
    queryKey: ['admin', 'users', search, status, page],
    queryFn: () => listUsers({ search, status, page }),
    placeholderData: keepPreviousData,
  });

  const action = useMutation({
    mutationFn: () =>
      target!.action === 'suspend'
        ? suspendUser(target!.user.id, reason.trim())
        : unsuspendUser(target!.user.id),
    onSuccess: () => {
      setTarget(undefined);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  const close = () => {
    setTarget(undefined);
    setReason('');
    action.reset();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Users</h1>
      <div className="flex flex-wrap gap-2">
        <Input
          className="w-64"
          placeholder="Search name or email"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <FilterSelect
          label="Status"
          value={status}
          options={STATUS_OPTIONS}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </div>

      {users.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : users.isError ? (
        <EmptyState title="Could not load users" description={users.error.message} />
      ) : users.data.data.length === 0 ? (
        <EmptyState title="No users" description="Nothing matches these filters." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.data.data.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.name ?? '—'}</TableCell>
                    <TableCell>{u.email ?? '—'}</TableCell>
                    <TableCell>{u.platformRole.replace('_', ' ')}</TableCell>
                    <TableCell>{u.plan.name}</TableCell>
                    <TableCell>
                      <Badge variant={u.status === 'ACTIVE' ? 'default' : 'destructive'} title={u.suspendedReason ?? undefined}>
                        {u.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{new Date(u.createdAt).toLocaleDateString()}</TableCell>
                    <TableCell className="text-right">
                      {u.platformRole !== 'SUPER_ADMIN' &&
                        (u.status === 'ACTIVE' ? (
                          <Button size="sm" variant="destructive" onClick={() => setTarget({ user: u, action: 'suspend' })}>
                            Suspend
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => setTarget({ user: u, action: 'unsuspend' })}>
                            Unsuspend
                          </Button>
                        ))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination meta={users.data.meta} onPage={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(open) => !open && close()}
        title={target?.action === 'suspend' ? `Suspend ${target.user.name ?? target.user.email}?` : 'Unsuspend this user?'}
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
            <Textarea id="suspend-reason" value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
