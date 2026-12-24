import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { Project } from '@deploycraft/shared';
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