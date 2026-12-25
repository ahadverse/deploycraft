import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { AdminProjectRow } from '@deploycraft/shared';

export const listAdminProjects = (query: string) =>
  apiFetchPage<AdminProjectRow>(`/admin/projects?${query}`);

export const setProjectEnabled = (id: number, enable: boolean) =>
  apiFetch<AdminProjectRow>(`/admin/projects/${id}/${enable ? 'enable' : 'disable'}`, {
    method: 'POST',
  });
