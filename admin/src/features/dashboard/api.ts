import { apiFetch } from '@deploycraft/api-client';
import type { AdminDashboard } from '@deploycraft/shared';

export const DASHBOARD_RANGES = [7, 30, 90] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

export const getDashboard = (days: DashboardRange) =>
  apiFetch<AdminDashboard>(`/admin/dashboard?days=${days}`);
