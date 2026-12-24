import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { AdminUserRow } from '@deploycraft/shared';
import { listQuery, type ListFilters } from '@/app/list-query';

export const listUsers = (filters: ListFilters) =>
  apiFetchPage<AdminUserRow>(`/admin/users?${listQuery(filters)}`);

export const suspendUser = (id: number, reason: string) =>
  apiFetch<AdminUserRow>(`/admin/users/${id}/suspend`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

export const unsuspendUser = (id: number) =>
  apiFetch<AdminUserRow>(`/admin/users/${id}/unsuspend`, { method: 'POST' });
