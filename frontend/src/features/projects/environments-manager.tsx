'use client';

import type { Environment } from '@deploycraft/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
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
} from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { StatusBadge } from '@/components/status-badge';
import {
  createEnvironment,
  deleteEnvironment,
  listProjectEnvironments,
  updateEnvironment,
} from './api';

function AddEnvironment({ projectId, onDone }: { projectId: number; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [branch, setBranch] = useState('');

  const create = useMutation({
    mutationFn: () => createEnvironment(projectId, { name: name.trim(), branch: branch.trim() }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project-envs', projectId] });
      onDone();
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="env-name">Name</Label>
          <Input
            id="env-name"
            placeholder="e.g. qa"
            maxLength={50}
            autoComplete="off"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Part of the site address. It cannot be changed later.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="env-branch">Branch</Label>
          <Input
            id="env-branch"
            placeholder="e.g. qa"
            maxLength={100}
            autoComplete="off"
            required
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Pushes to this branch deploy here.</p>
        </div>
      </div>
      {create.isError && <p className="text-sm text-destructive">{create.error.message}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending || !name.trim() || !branch.trim()}>
          {create.isPending ? 'Adding…' : 'Add environment'}
        </Button>
      </div>
    </form>
  );
}

function EditBranchDialog({ env, onClose }: { env: Environment; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [branch, setBranch] = useState(env.branch);

  const update = useMutation({
    mutationFn: () => updateEnvironment(env.id, { branch: branch.trim() }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project-envs', env.projectId] });
      onClose();
    },
  });

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Edit ${env.name}`}
      description="Pushes to the new branch deploy to this environment. The site already running stays until the next deployment."
      confirmLabel="Save"
      pending={update.isPending}
      disabled={!branch.trim() || branch.trim() === env.branch}
      error={update.error?.message}
      onConfirm={() => update.mutate()}
    >
      <div className="space-y-1.5">
        <Label htmlFor="edit-env-branch">Branch</Label>
        <Input
          id="edit-env-branch"
          maxLength={100}
          autoComplete="off"
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
        />
      </div>
    </ConfirmDialog>
  );
}

function DeleteEnvironmentDialog({ env, onClose }: { env: Environment; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState('');

  const remove = useMutation({
    mutationFn: () => deleteEnvironment(env.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project-envs', env.projectId] });
      onClose();
    },
  });

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Delete ${env.name}?`}
      description={
        <>
          This removes its deployments, incidents, cron jobs and environment variables. Its domains
          stay but are no longer attached. This cannot be undone. Type <strong>{env.name}</strong>{' '}
          to confirm.
        </>
      }
      confirmLabel="Delete environment"
      destructive
      pending={remove.isPending}
      disabled={typed !== env.name}
      error={remove.error?.message}
      onConfirm={() => remove.mutate()}
    >
      <div className="space-y-1.5">
        <Label htmlFor="confirm-env-name">Environment name</Label>
        <Input
          id="confirm-env-name"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </div>
    </ConfirmDialog>
  );
}

/** Settings → Environments: add, change the branch of, or delete this project's environments. */
export function EnvironmentsManager({ projectId }: { projectId: number }) {
  const environments = useQuery({
    queryKey: ['project-envs', projectId],
    queryFn: () => listProjectEnvironments(projectId),
  });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Environment | null>(null);
  const [deleting, setDeleting] = useState<Environment | null>(null);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Environments</CardTitle>
          <CardDescription>Each environment deploys one branch to its own address.</CardDescription>
        </div>
        {!adding && (
          <Button onClick={() => setAdding(true)}>
            <Plus />
            Add environment
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {adding && <AddEnvironment projectId={projectId} onDone={() => setAdding(false)} />}

        {environments.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : environments.isError ? (
          <EmptyState
            tone="error"
            title="Could not load environments"
            description={environments.error.message}
          />
        ) : environments.data.length === 0 ? (
          <EmptyState title="No environments" description="Add one to start deploying." />
        ) : (
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Live deployment</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {environments.data.map((env) => (
                  <TableRow key={env.id}>
                    <TableCell className="font-medium">{env.name}</TableCell>
                    <TableCell className="font-mono text-xs">{env.branch}</TableCell>
                    <TableCell>
                      <StatusBadge status={env.status} />
                    </TableCell>
                    <TableCell>
                      {env.currentDeploymentId ? (
                        <Link
                          className="text-brand hover:underline"
                          href={`/deployments/${env.currentDeploymentId}`}
                        >
                          #{env.currentDeploymentId}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Edit ${env.name}`}
                          title="Edit branch"
                          onClick={() => setEditing(env)}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          aria-label={`Delete ${env.name}`}
                          title="Delete"
                          onClick={() => setDeleting(env)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {editing && (
        <EditBranchDialog key={editing.id} env={editing} onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <DeleteEnvironmentDialog
          key={deleting.id}
          env={deleting}
          onClose={() => setDeleting(null)}
        />
      )}
    </Card>
  );
}
