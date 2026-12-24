import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { AdminProjectRow } from '@deploycraft/shared';
import { listQuery, type ListFilters } from '@/app/list-query';

export const listAdminProjects = (filters: ListFilters) =>
  apiFetchPage<AdminProjectRow>(`/admin/projects?${listQuery(filters)}`);

export const setProjectEnabled = (id: number, enable: boolean) =>
  apiFetch<AdminProjectRow>(`/admin/projects/${id}/${enable ? 'enable' : 'disable'}`, {
    method: 'POST',
  });
