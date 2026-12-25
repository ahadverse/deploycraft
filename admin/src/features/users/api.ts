import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { AdminPlanRow, AdminUserRow } from '@deploycraft/shared';

export const listUsers = (query: string) => apiFetchPage<AdminUserRow>(`/admin/users?${query}`);

/** Plans for the plan filter. A sub-admin without the plans area gets 403: the filter hides. */
export const listPlanOptions = () =>
  apiFetchPage<AdminPlanRow>('/admin/plans?limit=100&sort=name&order=asc');

export const suspendUser = (id: number, reason: string) =>
  apiFetch<AdminUserRow>(`/admin/users/${id}/suspend`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

/** "Log in as user": a one-minute link that opens the user app as them, read-only. */
export const startImpersonation = (id: number) =>
  apiFetch<{ url: string; expiresInSeconds: number }>(`/admin/users/${id}/impersonate`, {
    method: 'POST',
  });

export const unsuspendUser = (id: number) =>
  apiFetch<AdminUserRow>(`/admin/users/${id}/unsuspend`, { method: 'POST' });
