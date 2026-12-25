import { apiFetch } from '@deploycraft/api-client';
import type { AdminSystemHealth } from '@deploycraft/shared';

export const getSystemHealth = () => apiFetch<AdminSystemHealth>('/admin/system/health');
