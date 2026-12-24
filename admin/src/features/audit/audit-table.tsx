import {
  Badge,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import type { AdminAuditLog } from './api';

type AuditTableProps = {
  logs: AdminAuditLog[];
  isLoading: boolean;
  onSelect: (log: AdminAuditLog) => void;
};

export function AuditTable({ logs, isLoading, onSelect }: AuditTableProps) {
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (logs.length === 0) {
    return <p className="text-sm text-muted-foreground">No audit entries match these filters.</p>;
  }

  return (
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
        {logs.map((log) => (
          <TableRow key={log.id} onClick={() => onSelect(log)} className="cursor-pointer">
            <TableCell>{new Date(log.ts).toLocaleString()}</TableCell>
            <TableCell>
              <span className="mr-2">{log.actorId ?? '—'}</span>
              {log.isAdmin ? <Badge>Admin</Badge> : null}
            </TableCell>
            <TableCell>{log.action}</TableCell>
            <TableCell>
              {log.resourceType}
              {log.resourceId ? ` #${log.resourceId}` : ''}
            </TableCell>
            <TableCell>{log.projectId ?? '—'}</TableCell>
            <TableCell>{log.ip ?? '—'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}