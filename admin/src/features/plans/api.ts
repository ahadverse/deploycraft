import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { AdminPlanRow } from '@deploycraft/shared';

export type PlanInput = Pick<
  AdminPlanRow,
  'name' | 'maxProjects' | 'buildMinutes' | 'bandwidthGb' | 'memoryMb' | 'cpu'
>;

export const listPlans = (query: string) => apiFetchPage<AdminPlanRow>(`/admin/plans?${query}`);

export const createPlan = (data: PlanInput) =>
  apiFetch<AdminPlanRow>('/admin/plans', { method: 'POST', body: JSON.stringify(data) });

export const updatePlan = (id: number, data: Partial<PlanInput>) =>
  apiFetch<AdminPlanRow>(`/admin/plans/${id}`, { method: 'PATCH', body: JSON.stringify(data) });

export const deletePlan = (id: number) =>
  apiFetch<void>(`/admin/plans/${id}`, { method: 'DELETE' });
