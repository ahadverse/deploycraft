import type { AdminReportRow } from '@deploycraft/shared';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Textarea,
} from '@deploycraft/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import {
  DataTable,
  FilterSelect,
  ListToolbar,
  Pagination,
  useListParams,
  useListQuery,
  type Column,
} from '@/components/list';
import { Spinner } from '@/components/loading';
import { IconAction, RowActions } from '@/components/icon-action';
import { PageHeader } from '@/components/page-header';
import { StatusBadge, type Tone } from '@/components/status-badge';
import { decideReport, listReports } from './api';

const STATUSES = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'DISMISSED', label: 'Dismissed' },
];
const TONE: Record<AdminReportRow['status'], Tone> = {
  PENDING: 'warning',
  RESOLVED: 'success',
  DISMISSED: 'neutral',
};
const label = (status: AdminReportRow['status']) =>
  STATUSES.find((s) => s.value === status)?.label ?? status;

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{name}</p>
      <div className="text-sm">{children}</div>
    </div>
  );
}

/** T67: abuse reports with search, filters and sorting; a detail view to resolve or dismiss. */
export function AdminReportsPage() {
  const queryClient = useQueryClient();
  // Opens on what needs attention: pending reports.
  const list = useListParams({
    sort: 'createdAt',
    filters: ['status'] as const,
    defaults: { status: 'PENDING' },
  });
  const reports = useListQuery(['admin', 'reports'], list.apiQuery, listReports);
  const [open, setOpen] = useState<AdminReportRow>();
  const [note, setNote] = useState('');

  const decide = useMutation({
    mutationFn: (decision: 'resolve' | 'dismiss') => decideReport(open!.id, decision, note),
    onSuccess: () => {
      setOpen(undefined);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] });
    },
  });
  const show = (report: AdminReportRow) => {
    decide.reset();
    setNote(report.note ?? '');
    setOpen(report);
  };

  const columns: Column<AdminReportRow>[] = [
    {
      key: 'project',
      header: 'Project',
      sortKey: 'project',
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{r.project.name}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">{r.project.slug}</p>
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      sortKey: 'reason',
      cell: (r) => <span className="line-clamp-1 max-w-64">{r.reason}</span>,
    },
    { key: 'reporter', header: 'Reporter', sortKey: 'reporter', cell: (r) => r.reporterEmail },
    {
      key: 'status',
      header: 'Status',
      sortKey: 'status',
      cell: (r) => <StatusBadge tone={TONE[r.status]}>{label(r.status)}</StatusBadge>,
    },
    {
      key: 'createdAt',
      header: 'Received',
      sortKey: 'createdAt',
      firstOrder: 'desc',
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {new Date(r.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => (
        <RowActions>
          <IconAction
            icon={r.status === 'PENDING' ? 'clipboardCheck' : 'eye'}
            label={r.status === 'PENDING' ? 'Review report' : 'View report'}
            tone={r.status === 'PENDING' ? 'primary' : 'default'}
            onClick={() => show(r)}
          />
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        icon="flag"
        title="Abuse reports"
        description="Reports about projects, from anyone. Review and close each one."
      />
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Search project, reason or reporter"
        active={
          (list.filters.status !== 'PENDING' && list.filters.status ? 1 : 0) + (list.search ? 1 : 0)
        }
        onClear={list.clearFilters}
      >
        <FilterSelect
          label="Status"
          allLabel="All statuses"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={STATUSES}
        />
      </ListToolbar>
      <DataTable
        columns={columns}
        rows={reports.data?.data}
        rowKey={(r) => r.id}
        sort={list.sort}
        order={list.order}
        onSort={list.toggleSort}
        loading={reports.isPending}
        fetching={reports.isFetching}
        error={reports.isError ? reports.error.message : undefined}
        onRowClick={show}
        empty={{
          icon: 'flag',
          title:
            list.filters.status === 'PENDING' && !list.search
              ? 'Nothing to review'
              : 'No reports found',
          description:
            list.filters.status === 'PENDING' && !list.search
              ? 'Every report has been handled.'
              : 'Try another search or status.',
        }}
      />
      {reports.data && (
        <Pagination
          meta={reports.data.meta}
          onPage={list.setPage}
          onLimit={list.setLimit}
          noun="reports"
        />
      )}

      <Dialog
        open={Boolean(open)}
        onOpenChange={(o) => !o && !decide.isPending && setOpen(undefined)}
      >
        <DialogContent className="sm:max-w-lg">
          {open && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <DialogTitle>Report #{open.id}</DialogTitle>
                  <StatusBadge tone={TONE[open.status]}>{label(open.status)}</StatusBadge>
                </div>
                <DialogDescription>{open.reason}</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
                <Field name="Project">
                  {open.project.name}{' '}
                  {open.project.status === 'SUSPENDED' && (
                    <StatusBadge tone="danger">Disabled</StatusBadge>
                  )}
                </Field>
                <Field name="Owner">{open.user?.name ?? open.user?.email ?? '—'}</Field>
                <Field name="Reporter">{open.reporterEmail}</Field>
                <Field name="Received">{new Date(open.createdAt).toLocaleString()}</Field>
              </div>
              <Field name="Details">
                <p className="whitespace-pre-wrap">{open.details ?? 'No details given.'}</p>
              </Field>
              {open.status === 'PENDING' ? (
                <div className="space-y-1">
                  <Label htmlFor="report-note">Note (optional)</Label>
                  <Textarea
                    id="report-note"
                    value={note}
                    maxLength={2000}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="What you did, e.g. disabled the project"
                  />
                  <p className="text-xs text-muted-foreground">
                    To act on the project, disable it from the Projects page.
                  </p>
                </div>
              ) : (
                <Field name={open.status === 'RESOLVED' ? 'Resolved by' : 'Dismissed by'}>
                  {open.resolvedBy?.name ?? 'An admin'}
                  {open.resolvedAt ? ` · ${new Date(open.resolvedAt).toLocaleString()}` : ''}
                  {open.note && (
                    <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{open.note}</p>
                  )}
                </Field>
              )}
              {decide.isError && <p className="text-sm text-destructive">{decide.error.message}</p>}
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setOpen(undefined)}
                  disabled={decide.isPending}
                >
                  Close
                </Button>
                {open.status === 'PENDING' && (
                  <>
                    <Button
                      variant="outline"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate('dismiss')}
                    >
                      {decide.isPending && decide.variables === 'dismiss' && <Spinner />} Dismiss
                    </Button>
                    <Button disabled={decide.isPending} onClick={() => decide.mutate('resolve')}>
                      {decide.isPending && decide.variables === 'resolve' && <Spinner />} Resolve
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
