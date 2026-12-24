import { apiFetchPage } from '@deploycraft/api-client';
import type { Project, Release } from '@deploycraft/shared';

export type ReleaseRow = Release & { _count: { deployments: number } };

export function listProjects() {
    return apiFetchPage<Project>('/projects?limit=100');
}

export function listReleases(projectId: number, page: number) {
    return apiFetchPage<ReleaseRow>(`/projects/${projectId}/releases?page=${page}&limit=20`);
}

export type DeploymentItem = { id: number; commitSha: string; status: string };

export type ReleaseDetail = Release & {
    deployments: (DeploymentItem & { environment: { name: string } })[];
};