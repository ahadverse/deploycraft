'use client';

import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { apiFetch } from '@deploycraft/api-client';
import type { Environment } from '@deploycraft/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StatusBadge } from '@/components/status-badge';
import { AddressCard } from './address-card';
import {
  addDomain,
  deleteDomain,
  listDomains,
  updateDomain,
  verifyDomain,
  type DomainRow,
  type DomainStatus,
} from './api';
import { DnsRecords } from './dns-records';

const STATUS: Record<DomainStatus, string> = {
  PENDING: 'Pending DNS',
  VERIFIED: 'Verified',
  ACTIVE: 'SSL active',
  FAILED: 'Error',
};

/** T50: the custom domains of a project. */
export function DomainsPanel({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const key = ['domains', projectId];
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });

  const domains = useQuery({ queryKey: key, queryFn: () => listDomains(projectId) });
  const environments = useQuery({
    queryKey: ['project-envs', projectId],
    queryFn: () =>
      apiFetch<(Environment & { platformUrl: string })[]>(`/projects/${projectId}/environments`),
  });

  // Add
  const [adding, setAdding] = useState(false);
  const [hostname, setHostname] = useState('');
  const [envId, setEnvId] = useState('');
  // The domain whose records are shown (just added, or just checked).
  const [shown, setShown] = useState<DomainRow>();
  // Edit / delete
  const [editing, setEditing] = useState<DomainRow>();
  const [editEnv, setEditEnv] = useState('');
  const [editRedirect, setEditRedirect] = useState('');
  const [removing, setRemoving] = useState<DomainRow>();

  const envOptions = environments.data ?? [];
  const firstEnv = envOptions.find((e) => e.name === 'production') ?? envOptions[0];

  const add = useMutation({
    mutationFn: () => addDomain(projectId, hostname, Number(envId || firstEnv?.id)),
    onSuccess: (domain) => {
      setAdding(false);
      setHostname('');
      setShown(domain);
      void refresh();
    },
  });
  const verify = useMutation({
    mutationFn: (id: number) => verifyDomain(id),
    onSuccess: (result) => {
      setShown(result);
      void refresh();
    },
  });
  const edit = useMutation({
    mutationFn: () =>
      updateDomain(editing!.id, {
        environmentId: Number(editEnv),
        redirectTo: editRedirect || null,
      }),
    onSuccess: () => {
      setEditing(undefined);
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteDomain(removing!.id),
    onSuccess: () => {
      if (shown?.id === removing?.id) setShown(undefined);
      setRemoving(undefined);
      void refresh();
    },
  });

  const openEdit = (d: DomainRow) => {
    edit.reset();
    setEditing(d);
    setEditEnv(String(d.environmentId ?? firstEnv?.id ?? ''));
    setEditRedirect(d.redirectTo ?? '');
  };

  return (
    <div className="space-y-4">
      {firstEnv && (
        <AddressCard
          projectId={projectId}
          url={firstEnv.platformUrl}
          live={Boolean(firstEnv.currentDeploymentId)}
        />
      )}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Your own domains</CardTitle>
          <Button
            onClick={() => {
              add.reset();
              setAdding(true);
            }}
            disabled={!envOptions.length}
          >
            Add domain
          </Button>
        </CardHeader>
        <CardContent>
          {domains.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : domains.isError ? (
            <p className="text-sm text-destructive">{domains.error.message}</p>
          ) : domains.data.length === 0 ? (
            <EmptyState
              title="No custom domains"
              description="Add a domain you own to serve this project on it."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Domain</TableHead>
                    <TableHead>Environment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Redirect</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {domains.data.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">
                        {d.status === 'ACTIVE' ? (
                          <a
                            className="text-brand hover:underline"
                            href={`https://${d.hostname}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {d.hostname}
                          </a>
                        ) : (
                          d.hostname
                        )}
                      </TableCell>
                      <TableCell>{d.environment?.name ?? '—'}</TableCell>
                      <TableCell>
                        <StatusBadge status={d.status}>{STATUS[d.status]}</StatusBadge>
                      </TableCell>
                      <TableCell>{d.redirectTo ? `→ ${d.redirectTo}` : '—'}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => setShown(d)}>
                            DNS records
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={verify.isPending && verify.variables === d.id}
                            onClick={() => verify.mutate(d.id)}
                          >
                            {verify.isPending && verify.variables === d.id ? 'Checking…' : 'Verify'}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openEdit(d)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              remove.reset();
                              setRemoving(d);
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {verify.isError && (
            <p className="mt-2 text-sm text-destructive">{verify.error.message}</p>
          )}
        </CardContent>
      </Card>

      {shown && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>DNS records for {shown.hostname}</CardTitle>
            <Button size="sm" variant="ghost" onClick={() => setShown(undefined)}>
              Close
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {'verified' in shown && (
              <p
                className={
                  (shown as { verified: boolean }).verified ? 'text-sm text-emerald-600' : 'text-sm'
                }
              >
                {(shown as { verified: boolean }).verified
                  ? 'All records are in place. The domain is verified.'
                  : 'Not verified yet. Add the records below at your DNS provider, then check again.'}
              </p>
            )}
            <DnsRecords records={shown.records} />
          </CardContent>
        </Card>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add domain</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (hostname.trim()) add.mutate();
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="domain-hostname">Domain</Label>
              <Input
                id="domain-hostname"
                placeholder="www.example.com"
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="domain-env">Environment</Label>
              <Select
                id="domain-env"
                className="w-full"
                value={envId || String(firstEnv?.id ?? '')}
                onChange={(e) => setEnvId(e.target.value)}
              >
                {envOptions.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name}
                  </option>
                ))}
              </Select>
            </div>
            {add.isError && <p className="text-sm text-destructive">{add.error.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!hostname.trim() || add.isPending}>
                {add.isPending ? 'Adding…' : 'Add'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editing?.hostname}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="edit-env">Environment</Label>
              <Select
                id="edit-env"
                className="w-full"
                value={editEnv}
                onChange={(e) => setEditEnv(e.target.value)}
              >
                {envOptions.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-redirect">Redirect to</Label>
              <Select
                id="edit-redirect"
                className="w-full"
                value={editRedirect}
                onChange={(e) => setEditRedirect(e.target.value)}
              >
                <option value="">No redirect</option>
                {(domains.data ?? [])
                  .filter((d) => d.id !== editing?.id && !d.redirectTo)
                  .map((d) => (
                    <option key={d.id} value={d.hostname}>
                      {d.hostname}
                    </option>
                  ))}
              </Select>
              <p className="text-xs text-muted-foreground">
                For example, send www.example.com to example.com.
              </p>
            </div>
            {edit.isError && <p className="text-sm text-destructive">{edit.error.message}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(undefined)}>
              Cancel
            </Button>
            <Button disabled={edit.isPending} onClick={() => edit.mutate()}>
              {edit.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(undefined)}
        title={`Delete ${removing?.hostname}?`}
        description="The domain stops serving this project. Domains that redirect to it stop redirecting."
        confirmLabel="Delete"
        destructive
        pending={remove.isPending}
        error={remove.error?.message}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
