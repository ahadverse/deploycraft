import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import { authUserSchema, type AuthUser, type Environment, type Project } from '@deploycraft/shared';
import type { createProjectSchema, updateProjectSchema } from '@deploycraft/shared';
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

/** Where the user installs the GitHub App, or changes which repositories it may read. */
export function getGithubInstallUrl() {
  return apiFetch<{ url: string }>('/github/install-url');
}

/** The signed-in user; githubId is null until a GitHub account is linked. */
export async function getMe(): Promise<AuthUser> {
  const parsed = authUserSchema.safeParse(await apiFetch<unknown>('/me'));
  if (!parsed.success) throw new Error('The server returned an invalid user profile');
  return parsed.data;
}

/** Links GitHub to this account (a full-page visit), then comes back to `next`. */
export const githubConnectHref = (next: '/projects/new' | '/settings') =>
  `/api/v1/auth/github?connect=1&next=${encodeURIComponent(next)}`;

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

export function createEnvironment(projectId: number, body: { name: string; branch: string }) {
  return apiFetch<Environment>(`/projects/${projectId}/environments`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/** Only the branch can change: the name is part of the site's address. */
export function updateEnvironment(id: number, body: { branch: string }) {
  return apiFetch<Environment>(`/environments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function deleteEnvironment(id: number) {
  return apiFetch<void>(`/environments/${id}`, { method: 'DELETE' });
}

// --- T48: Environment comparison ---

export interface EnvCompareOnlyItem {
  key: string;
  isSecret: boolean;
}

export interface EnvCompareBothItem {
  key: string;
  isSecret: boolean;
  differs: boolean;
}

export interface EnvCompareResult {
  onlyInA: EnvCompareOnlyItem[];
  onlyInB: EnvCompareOnlyItem[];
  inBoth: EnvCompareBothItem[];
}

export function compareEnvironments(projectId: number, a: number, b: number) {
  return apiFetch<EnvCompareResult>(`/projects/${projectId}/env-compare?a=${a}&b=${b}`);
}
// --- T37: Project settings ---

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export function updateProject(id: number, payload: UpdateProjectInput) {
  return apiFetch<Project>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export function deleteProject(id: number) {
  return apiFetch<void>(`/projects/${id}`, { method: 'DELETE' });
}
