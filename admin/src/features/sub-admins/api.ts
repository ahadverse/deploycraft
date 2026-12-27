import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { AdminSubAdminRow } from '@deploycraft/shared';

export const AREAS = [
  { value: 'users', label: 'Users' },
  { value: 'projects', label: 'Projects' },
  { value: 'plans', label: 'Plans' },
  { value: 'reports', label: 'Reports' },
  { value: 'system', label: 'System' },
] as const;

export const listSubAdmins = (query: string) =>
  apiFetchPage<AdminSubAdminRow>(`/admin/sub-admins?${query}`);

export const createSubAdmin = (data: {
  name: string;
  email: string;
  password: string;
  permissions: string[];
}) =>
  apiFetch<AdminSubAdminRow>('/admin/sub-admins', { method: 'POST', body: JSON.stringify(data) });

export const updateSubAdmin = (
  userId: number,
  data: { permissions?: string[]; password?: string },
) =>
  apiFetch<AdminSubAdminRow>(`/admin/sub-admins/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });

export const removeSubAdmin = (userId: number) =>
  apiFetch<void>(`/admin/sub-admins/${userId}`, { method: 'DELETE' });
