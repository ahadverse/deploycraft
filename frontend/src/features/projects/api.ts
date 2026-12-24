import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { Environment, Project } from '@deploycraft/shared';
import type { createProjectSchema } from '@deploycraft/shared';
import type { z } from 'zod';

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export interface GithubRepo {
  id: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
}

export function listProjects(page = 1, limit = 20) {
  return apiFetchPage<Project>(`/projects?page=${page}&limit=${limit}`);
}

export function getProject(id: number) {
  return apiFetch<Project>(`/projects/${id}`);
}

export function listGithubRepos() {
  return apiFetch<GithubRepo[]>('/github/repos');
}

export function createProject(payload: CreateProjectInput) {
  return apiFetch<Project>('/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- T38: Environment variables ---

export interface EnvVarRow {
  id: number;
  key: string;
  /** null for secret — value never leaves the server */
  value: string | null;
  isSecret: boolean;
}

export interface SaveEnvVarInput {
  key: string;
  value?: string;
  isSecret: boolean;
}

export function listEnvironmentVariables(environmentId: number) {
  return apiFetch<EnvVarRow[]>(`/environments/${environmentId}/env-vars`);
}

export function saveEnvironmentVariables(
  environmentId: number,
  variables: SaveEnvVarInput[],
) {
  return apiFetch<EnvVarRow[]>(`/environments/${environmentId}/env-vars`, {
    method: 'PUT',
    body: JSON.stringify({ variables }),
  });
}

export function listProjectEnvironments(projectId: number) {
  return apiFetch<Environment[]>(`/projects/${projectId}/environments`);
}