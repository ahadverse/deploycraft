import type { AdminProjectRow } from '@deploycraft/shared';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FilterSelect, Pagination } from '@/components/pagination';
import { listAdminProjects, setProjectEnabled } from './api';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Disabled' },
];

/** T39: all projects, with disable and enable. */
export function AdminProjectsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminProjectRow>();

  const projects = useQuery({
    queryKey: ['admin', 'projects', search, status, page],
    queryFn: () => listAdminProjects({ search, status, page }),
    placeholderData: keepPreviousData,
  });
  const enabling = target?.status === 'SUSPENDED';
  const action = useMutation({
    mutationFn: () => setProjectEnabled(target!.id, enabling),
    onSuccess: () => {
      setTarget(undefined);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'projects'] });
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Projects</h1>
      <div className="flex flex-wrap gap-2">
        <Input
          className="w-64"
          placeholder="Search project, repo or owner"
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

      {projects.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : projects.isError ? (
        <EmptyState title="Could not load projects" description={projects.error.message} />
      ) : projects.data.data.length === 0 ? (
        <EmptyState title="No projects" description="Nothing matches these filters." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Repository</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.data.data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell>{p.user.name ?? p.user.email ?? '—'}</TableCell>
                    <TableCell>{p.repoFullName}</TableCell>
                    <TableCell>
                      <Badge variant={p.status === 'ACTIVE' ? 'default' : 'destructive'}>
                        {p.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant={p.status === 'ACTIVE' ? 'destructive' : 'outline'}
                        onClick={() => {
                          action.reset();
                          setTarget(p);
                        }}
                      >
                        {p.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination meta={projects.data.meta} onPage={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(open) => !open && setTarget(undefined)}
        title={enabling ? `Enable ${target?.name}?` : `Disable ${target?.name}?`}
        description={enabling ? 'The owner can deploy it again.' : 'New deployments of this project are refused.'}
        confirmLabel={enabling ? 'Enable' : 'Disable'}
        destructive={!enabling}
        pending={action.isPending}
        error={action.error?.message}
        onConfirm={() => action.mutate()}
      />
    </div>
  );
}
