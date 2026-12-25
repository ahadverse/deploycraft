import type { AdminSubAdminRow } from '@deploycraft/shared';
import {
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
} from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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
  const subAdmins = useQuery({ queryKey: KEY, queryFn: listSubAdmins });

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Sub-admins</h1>
        <Button
          onClick={() => {
            add.reset();
            setAdding(true);
          }}
        >
          Add sub-admin
        </Button>
      </div>

      {subAdmins.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : subAdmins.isError ? (
        <EmptyState title="Could not load sub-admins" description={subAdmins.error.message} />
      ) : subAdmins.data.length === 0 ? (
        <EmptyState
          title="No sub-admins"
          description="A sub-admin gets its own sign-in and only the areas you allow."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Can open</TableHead>
                <TableHead>Last sign-in</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {subAdmins.data.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name ?? '—'}</TableCell>
                  <TableCell>{s.email ?? '—'}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {s.permissions.length === 0 ? (
                        <span className="text-muted-foreground">Audit log only</span>
                      ) : (
                        s.permissions.map((p) => (
                          <Badge key={p} variant="secondary">
                            {AREAS.find((a) => a.value === p)?.label ?? p}
                          </Badge>
                        ))
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleString() : 'Never'}
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button size="sm" variant="outline" onClick={() => openEdit(s)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => setRemoving(s)}>
                      Remove
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
              <Input id="sa-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sa-email">Email (their admin sign-in)</Label>
              <Input id="sa-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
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
                At least {MIN_PASSWORD} characters. Give it to them in person; they can change it later.
              </p>
            </div>
            <AreaPicker value={areas} onChange={setAreas} />
            {add.isError && <p className="text-sm text-destructive">{add.error.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!addReady || add.isPending}>
                {add.isPending ? 'Adding…' : 'Add'}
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
                disabled={edit.isPending || (newPassword.length > 0 && newPassword.length < MIN_PASSWORD)}
              >
                {edit.isPending ? 'Saving…' : 'Save'}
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
    </div>
  );
}
