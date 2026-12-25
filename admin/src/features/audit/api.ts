import { apiFetchPage } from '@deploycraft/api-client';

export type AdminAuditLog = {
  id: string;
  actorId: number | null;
  ownerId: number | null;
  projectId: number | null;
  isAdmin: boolean;
  action: string;
  resourceType: string;
  resourceId: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  ts: string;
};

export const listAdminAuditLogs = (query: string) =>
  apiFetchPage<AdminAuditLog>(`/admin/audit-logs?${query}`);

/** The CSV of every entry the current search and filters match (no paging). */
export const adminAuditExportUrl = (query: string) => {
  const params = new URLSearchParams(query);
  params.delete('page');
  params.delete('limit');
  return `/api/v1/admin/audit-logs/export?${params}`;
};
