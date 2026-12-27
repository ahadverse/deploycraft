'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
  Card,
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
import { Download, ScrollText } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Pager } from '@/components/pager';
import { dateTime } from '@/lib/format';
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
    <div className="space-y-6">
      <PageHeader
        icon={ScrollText}
        title="Audit log"
        description="Every change, who did it, and when."
        actions={
          <Button variant="outline" render={<a href={auditExportUrl(filters)} />}>
            <Download />
            Export CSV
          </Button>
        }
      />
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label="Action"
          placeholder="Action"
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            resetPage();
          }}
          className="w-44"
        />
        <Input
          aria-label="Project ID"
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
          aria-label="From"
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
            resetPage();
          }}
          className="w-40"
        />
        <Input
          type="date"
          aria-label="To"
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
        <EmptyState
          tone="error"
          title="Could not load audit logs"
          description="Sign in and try again."
        />
      ) : query.data.data.length === 0 ? (
        <EmptyState title="No audit entries" description="Nothing matches these filters." />
      ) : (
        <Card className="py-0">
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
                <TableRow
                  key={item.id}
                  onClick={() => setSelected(item)}
                  className="cursor-pointer"
                >
                  <TableCell className="text-muted-foreground">{dateTime(item.ts)}</TableCell>
                  <TableCell>{item.actorId ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{item.action}</Badge>
                  </TableCell>
                  <TableCell>
                    {item.resourceType} {item.resourceId ?? ''}
                  </TableCell>
                  <TableCell>{item.projectId ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs">{item.ip ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {selected ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <h2 className="mb-2 text-sm font-semibold">Before</h2>
            <pre className="max-h-80 overflow-auto rounded-xl border bg-card p-4 font-mono text-xs">
              {JSON.stringify(selected.before ?? null, null, 2)}
            </pre>
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold">After</h2>
            <pre className="max-h-80 overflow-auto rounded-xl border bg-card p-4 font-mono text-xs">
              {JSON.stringify(selected.after ?? null, null, 2)}
            </pre>
          </div>
          <Button variant="outline" className="w-fit" onClick={() => setSelected(null)}>
            Close detail
          </Button>
        </div>
      ) : null}
      <Pager
        page={page}
        hasNext={Boolean(query.data && page < query.data.meta.totalPages)}
        onPage={setPage}
      />
    </div>
  );
}
