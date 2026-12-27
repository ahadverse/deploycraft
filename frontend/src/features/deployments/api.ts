import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { Deployment, DeploymentStep, Project } from '@deploycraft/shared';

export interface DeploymentFilters {
  status?: string;
  branch?: string;
  environment?: number;
  /** T59: PR for preview deployments. */
  trigger?: string;
  page?: number;
}

export type DeploymentDetail = Deployment & {
  projectName: string;
  /** A rollback needs the image of the deployment it goes back to. */
  hasImage: boolean;
  steps: DeploymentStep[];
  environment: { name: string; currentDeploymentId: number | null };
};

export function listProjects() {
  return apiFetchPage<Project>('/projects?limit=100');
}

export function listDeployments(projectId: number, filters: DeploymentFilters) {
  const query = new URLSearchParams();
  if (filters.status) query.set('status', filters.status);
  if (filters.branch) query.set('branch', filters.branch);
  if (filters.environment) query.set('environment', String(filters.environment));
  if (filters.trigger) query.set('trigger', filters.trigger);
  query.set('page', String(filters.page ?? 1));
  return apiFetchPage<Deployment>(`/projects/${projectId}/deployments?${query}`);
}

export function getDeployment(id: number) {
  return apiFetch<DeploymentDetail>(`/deployments/${id}`);
}

/** Deploys the newest commit of the environment's branch. */
export function createDeployment(projectId: number, environmentId: number) {
  return apiFetch<Deployment>(`/projects/${projectId}/deployments`, {
    method: 'POST',
    body: JSON.stringify({ environmentId }),
  });
}

// T32
export type DeploymentAction = 'cancel' | 'retry' | 'redeploy' | 'rollback';

export function runDeploymentAction(id: number, action: DeploymentAction, reason?: string) {
  return apiFetch<Deployment>(`/deployments/${id}/${action}`, {
    method: 'POST',
    body: action === 'rollback' ? JSON.stringify({ reason }) : undefined,
  });
}
