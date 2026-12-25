import { apiFetchPage } from '@deploycraft/api-client';
import type { AdminDeploymentRow, AdminUserRow } from '@deploycraft/shared';

export const listAdminDeployments = (query: string) =>
  apiFetchPage<AdminDeploymentRow>(`/admin/deployments?${query}`);

/** Users for the user filter. Without the users area the API answers 403: the picker says so. */
export const searchUserOptions = (search: string) => {
  const query = new URLSearchParams({ limit: '8', sort: 'name', order: 'asc' });
  if (search.trim()) query.set('search', search.trim());
  return apiFetchPage<AdminUserRow>(`/admin/users?${query.toString()}`);
};
