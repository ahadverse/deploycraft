import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@deploycraft/ui';
import {
  adminAuditExportUrl,
  listAdminAuditLogs,
  type AdminAuditFilters,
  type AdminAuditLog,
} from './api';
import { AuditFilters } from './audit-filters';
import { AuditTable } from './audit-table';

export function AdminAuditPage() {
  const [filters, setFilters] = useState<AdminAuditFilters>({ page: 1 });
  const [selected, setSelected] = useState<AdminAuditLog | null>(null);
  const page = filters.page ?? 1;
  const query = useQuery({
    queryKey: ['admin-audit-logs', filters],
    queryFn: () => listAdminAuditLogs(filters),
  });
  const totalPages = query.data?.meta.totalPages ?? 1;

  return (
    <div className="space-y-4 p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Admin audit log</h1>
          <p className="text-sm text-muted-foreground">Every change across all users.</p>
        </div>
        <a
          href={adminAuditExportUrl(filters)}
          className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Export CSV
        </a>
      </div>

      <AuditFilters filters={filters} onChange={setFilters} />
      {query.isError ? (
        <p className="text-sm text-destructive">Could not load audit logs.</p>
      ) : null}
      <AuditTable logs={query.data?.data ?? []} isLoading={query.isLoading} onSelect={setSelected} />

      {selected ? (
        <div className="space-y-2 rounded-md border p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">
              {selected.action} · {selected.resourceType}
            </h2>
            <Button onClick={() => setSelected(null)}>Close</Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-sm font-medium">Before</p>
              <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">
                {JSON.stringify(selected.before ?? null, null, 2)}
              </pre>
            </div>
            <div>
              <p className="text-sm font-medium">After</p>
              <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">
                {JSON.stringify(selected.after ?? null, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex items-center gap-2">
        <Button disabled={page <= 1} onClick={() => setFilters({ ...filters, page: page - 1 })}>
          Previous
        </Button>
        <span className="text-sm text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        <Button
          disabled={page >= totalPages}
          onClick={() => setFilters({ ...filters, page: page + 1 })}
        >
          Next
        </Button>
      </div>
    </div>
  );
}