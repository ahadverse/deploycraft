import { apiFetchPage } from '@deploycraft/api-client';

export type AuditLog = {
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

export type AuditFilters = {
  action?: string;
  project?: string;
  from?: string;
  to?: string;
  page?: number;
};

const buildQuery = (filters: AuditFilters) => {
  const query = new URLSearchParams();
  if (filters.action) query.set('action', filters.action);
  if (filters.project) query.set('project', filters.project);
  if (filters.from) query.set('from', new Date(filters.from).toISOString());
  if (filters.to) query.set('to', new Date(filters.to).toISOString());
  if (filters.page) query.set('page', String(filters.page));
  return query;
};

export const listAuditLogs = (filters: AuditFilters) =>
  apiFetchPage<AuditLog>(`/me/audit-logs?${buildQuery(filters).toString()}`);

export const auditExportUrl = (filters: AuditFilters) =>
  `/api/v1/me/audit-logs/export?${buildQuery({ ...filters, page: undefined }).toString()}`;
