import type { AdminReportRow } from '@deploycraft/shared';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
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
import { decideReport, listReports } from './api';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'DISMISSED', label: 'Dismissed' },
  { value: '', label: 'All' },
];

const statusVariant = (status: AdminReportRow['status']) =>
  status === 'PENDING' ? 'destructive' : status === 'RESOLVED' ? 'default' : 'outline';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs uppercase text-muted-foreground">{label}</p>
      <div className="text-sm">{children}</div>
    </div>
  );
}

/** T67: abuse reports by status, a detail view, and resolve / dismiss with a note. */
export function AdminReportsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<AdminReportRow>();
  const [note, setNote] = useState('');

  const reports = useQuery({
    queryKey: ['admin', 'reports', status, page],
    queryFn: () => listReports(status, page),
    placeholderData: keepPreviousData,
  });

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

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Abuse reports</h1>
      <FilterSelect
        label="Status"
        value={status}
        options={STATUS_OPTIONS}
        onChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
      />

      {reports.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : reports.isError ? (
        <EmptyState title="Could not load reports" description={reports.error.message} />
      ) : reports.data.data.length === 0 ? (
        <EmptyState title="No reports" description="Nothing with this status." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Reporter</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Received</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {reports.data.data.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.project.name}</TableCell>
                    <TableCell>{r.reason}</TableCell>
                    <TableCell>{r.reporterEmail}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(r.status)}>{r.status}</Badge>
                    </TableCell>
                    <TableCell>{new Date(r.createdAt).toLocaleString()}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => show(r)}>
                        {r.status === 'PENDING' ? 'Review' : 'View'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination meta={reports.data.meta} onPage={setPage} />
        </>
      )}

      <Dialog open={Boolean(open)} onOpenChange={(o) => !o && setOpen(undefined)}>
        <DialogContent>
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>Report #{open.id}</DialogTitle>
                <DialogDescription>{open.reason}</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Project">
                  {open.project.name}{' '}
                  {open.project.status === 'SUSPENDED' && <Badge variant="destructive">Disabled</Badge>}
                </Field>
                <Field label="Owner">{open.user?.name ?? open.user?.email ?? '—'}</Field>
                <Field label="Reporter">{open.reporterEmail}</Field>
                <Field label="Received">{new Date(open.createdAt).toLocaleString()}</Field>
              </div>
              <Field label="Details">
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
                <Field label={open.status === 'RESOLVED' ? 'Resolved' : 'Dismissed'}>
                  {open.resolvedBy?.name ?? 'An admin'}
                  {open.resolvedAt ? ` · ${new Date(open.resolvedAt).toLocaleString()}` : ''}
                  {open.note && <p className="mt-1 whitespace-pre-wrap">{open.note}</p>}
                </Field>
              )}
              {decide.isError && <p className="text-sm text-destructive">{decide.error.message}</p>}
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(undefined)} disabled={decide.isPending}>
                  Close
                </Button>
                {open.status === 'PENDING' && (
                  <>
                    <Button
                      variant="outline"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate('dismiss')}
                    >
                      Dismiss
                    </Button>
                    <Button disabled={decide.isPending} onClick={() => decide.mutate('resolve')}>
                      {decide.isPending ? 'Saving…' : 'Resolve'}
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
