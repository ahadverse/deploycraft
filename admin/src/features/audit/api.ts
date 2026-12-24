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

export type AdminAuditFilters = {
  action?: string;
  project?: string;
  actor?: string;
  isAdmin?: string;
  from?: string;
  to?: string;
  page?: number;
};

const buildQuery = (filters: AdminAuditFilters) => {
  const query = new URLSearchParams();
  if (filters.action) query.set('action', filters.action);
  if (filters.project) query.set('project', filters.project);
  if (filters.actor) query.set('actor', filters.actor);
  if (filters.isAdmin) query.set('isAdmin', filters.isAdmin);
  if (filters.from) query.set('from', new Date(filters.from).toISOString());
  if (filters.to) query.set('to', new Date(filters.to).toISOString());
  if (filters.page) query.set('page', String(filters.page));
  return query;
};

export const listAdminAuditLogs = (filters: AdminAuditFilters) =>
  apiFetchPage<AdminAuditLog>(`/admin/audit-logs?${buildQuery(filters).toString()}`);

export const adminAuditExportUrl = (filters: AdminAuditFilters) =>
  `/api/v1/admin/audit-logs/export?${buildQuery({ ...filters, page: undefined }).toString()}`;