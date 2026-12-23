'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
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
import { auditExportUrl, listAuditLogs, type AuditLog } from './api';

export function AuditLogPage() {
  const [action, setAction] = useState('');
  const [project, setProject] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const filters = { action, project, from, to, page };
  const query = useQuery({
    queryKey: ['audit-logs', filters],
    queryFn: () => listAuditLogs(filters),
  });
  const resetPage = () => setPage(1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Audit log</h1>
          <p className="text-sm text-muted-foreground">Every change, who did it, and when.</p>
        </div>
        <a
  href={auditExportUrl(filters)}
  className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
>
  Export CSV
</a>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Action"
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            resetPage();
          }}
          className="w-44"
        />
        <Input
          placeholder="Project ID"
          value={project}
          onChange={(event) => {
            setProject(event.target.value);
            resetPage();
          }}
          className="w-32"
        />
        <Input
          type="date"
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
            resetPage();
          }}
          className="w-40"
        />
        <Input
          type="date"
          value={to}
          onChange={(event) => {
            setTo(event.target.value);
            resetPage();
          }}
          className="w-40"
        />
      </div>
      {query.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : query.isError ? (
        <EmptyState title="Could not load audit logs" description="Sign in and try again." />
      ) : query.data.data.length === 0 ? (
        <EmptyState title="No audit entries" description="Nothing matches these filters." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Resource</TableHead>
              <TableHead>Project</TableHead>
              <TableHead>IP</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.data.map((item) => (
              <TableRow key={item.id} onClick={() => setSelected(item)} className="cursor-pointer">
                <TableCell>{new Date(item.ts).toLocaleString()}</TableCell>
                <TableCell>{item.actorId ?? '—'}</TableCell>
                <TableCell>
                  <Badge variant="outline">{item.action}</Badge>
                </TableCell>
                <TableCell>
                  {item.resourceType} {item.resourceId ?? ''}
                </TableCell>
                <TableCell>{item.projectId ?? '—'}</TableCell>
                <TableCell>{item.ip ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {selected ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <h2 className="mb-2 text-sm font-semibold">Before</h2>
            <pre className="max-h-80 overflow-auto rounded-md border p-3 text-xs">
              {JSON.stringify(selected.before ?? null, null, 2)}
            </pre>
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold">After</h2>
            <pre className="max-h-80 overflow-auto rounded-md border p-3 text-xs">
              {JSON.stringify(selected.after ?? null, null, 2)}
            </pre>
          </div>
          <Button variant="ghost" onClick={() => setSelected(null)}>
            Close detail
          </Button>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>
          Previous
        </Button>
        <span className="text-sm">Page {page}</span>
        <Button
          variant="outline"
          disabled={!query.data || page >= query.data.meta.totalPages}
          onClick={() => setPage((v) => v + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}