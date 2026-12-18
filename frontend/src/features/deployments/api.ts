import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { Deployment, Project } from '@deploycraft/shared';

export interface DeploymentFilters {
  status?: string;
  branch?: string;
  environment?: number;
  page?: number;
}

export function listProjects() {
  return apiFetchPage<Project>('/projects?limit=100');
}

export function listDeployments(projectId: number, filters: DeploymentFilters) {
  const query = new URLSearchParams();
  if (filters.status) query.set('status', filters.status);
  if (filters.branch) query.set('branch', filters.branch);
  if (filters.environment) query.set('environment', String(filters.environment));
  query.set('page', String(filters.page ?? 1));
  return apiFetchPage<Deployment>(`/projects/${projectId}/deployments?${query}`);
}

export function getDeployment(id: number) {
  return apiFetch<Deployment>(`/deployments/${id}`);
}